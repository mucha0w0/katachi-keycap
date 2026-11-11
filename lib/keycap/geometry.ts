import type { CrossSection, Manifold, ManifoldToplevel, Vec3 } from "manifold-3d";
import { stabilizerSpacing, type KeycapParams } from "./params";
import type { IndexedMesh } from "./stl";
import { textCrossSection, type LegendFont } from "./text";

export interface BuildResult {
  mesh: IndexedMesh;
  bbox: { min: Vec3; max: Vec3 };
  volume: number;
  components: number;
  warnings: string[];
  stabSpacing: number | null;
}

type Disposable = { delete(): void };

class Bin {
  private items: Disposable[] = [];
  add<T extends Disposable>(value: T): T {
    this.items.push(value);
    return value;
  }
  flush() {
    while (this.items.length) {
      try {
        this.items.pop()?.delete();
      } catch {
        /* already released */
      }
    }
  }
}

const DISH_SEGMENTS = 112;
const STEM_SEGMENTS = 64;

function roundedRect(
  api: ManifoldToplevel,
  width: number,
  depth: number,
  radius: number,
  segments: number,
): CrossSection {
  const w = Math.max(width, 0.4);
  const d = Math.max(depth, 0.4);
  const r = Math.min(Math.max(radius, 0), w / 2 - 0.02, d / 2 - 0.02);
  if (r < 0.04) return api.CrossSection.square([w, d], true);
  const core = api.CrossSection.square([w - 2 * r, d - 2 * r], true);
  const rounded = core.offset(r, "Round", 2, segments);
  core.delete();
  return rounded;
}

function taperedBody(
  api: ManifoldToplevel,
  bin: Bin,
  bottomW: number,
  bottomD: number,
  bottomR: number,
  topW: number,
  topD: number,
  topR: number,
  height: number,
): Manifold {
  const slab = 0.12;
  const bottomCs = bin.add(roundedRect(api, bottomW, bottomD, bottomR, 18));
  const topCs = bin.add(roundedRect(api, topW, topD, topR, 18));
  const bottom = bin.add(bottomCs.extrude(slab));
  const top = bin.add(topCs.extrude(slab).translate([0, 0, Math.max(height, slab)]));
  return bin.add(api.Manifold.hull([bottom, top]));
}

function straightPlate(
  api: ManifoldToplevel,
  bin: Bin,
  width: number,
  depth: number,
  radius: number,
  z0: number,
  z1: number,
): Manifold {
  const height = Math.max(0.15, z1 - z0);
  const profile = bin.add(roundedRect(api, width, depth, radius, 18));
  return bin.add(profile.extrude(height).translate([0, 0, z0]));
}

interface Dish {
  flat: boolean;
  H: number;
  theta: number;
  up: Vec3;
  down: Vec3;
  R: number;
  center: Vec3;
  cutter: (delta: number) => Manifold;
  surfaceZ: (x: number, y: number) => number;
}

function buildDish(api: ManifoldToplevel, bin: Bin, params: KeycapParams, warnings: string[]): Dish {
  const theta = (params.topTilt * Math.PI) / 180;
  const H = params.height + params.topSurfaceOffset;
  const up: Vec3 = [0, -Math.sin(theta), Math.cos(theta)];
  const down: Vec3 = [-up[0], -up[1], -up[2]];
  const depth = params.dishType === "flat" ? 0 : params.dishDepth;
  const flat = depth < 0.08;
  if (!flat && params.dishType !== "flat" && params.dishDepth < 0.08) {
    warnings.push("ディッシュが浅すぎるため、平面として扱いました。");
  }

  const chordBase = params.dishType === "spherical"
    ? Math.min(params.topWidth, params.topDepth)
    : params.topDepth;
  const chord = Math.max(4, chordBase * 0.9);
  const d = Math.min(depth, Math.max(0.08, H * 0.55));
  if (!flat && d + 0.02 < depth) {
    warnings.push("ディッシュが深すぎるため、天面が落ちない範囲に抑えました。");
  }
  const R = flat ? 0 : (chord * chord) / (8 * d) + d / 2;
  const center: Vec3 = [
    up[0] * (R - d),
    up[1] * (R - d),
    H + up[2] * (R - d),
  ];

  const segments = R > 140 ? 72 : R > 70 ? 96 : DISH_SEGMENTS;

  const halfSpace = (delta: number) => {
    const point: Vec3 = [0, 0, H];
    const shifted: Vec3 = [
      point[0] + down[0] * delta,
      point[1] + down[1] * delta,
      point[2] + down[2] * delta,
    ];
    const box = api.Manifold.cube([420, 420, 180], true)
      .translate([0, 0, 90])
      .rotate([params.topTilt, 0, 0])
      .translate(shifted);
    return bin.add(box);
  };

  const cutter = (delta: number) => {
    if (flat) return halfSpace(delta);
    const radius = Math.max(0.8, R + delta);
    if (params.dishType === "spherical") {
      return bin.add(api.Manifold.sphere(radius, segments).translate(center));
    }
    const length = Math.max(params.bottomWidth, params.topWidth) + 40;
    return bin.add(
      api.Manifold.cylinder(length, radius, radius, segments, true)
        .rotate([0, 90, 0])
        .translate(center),
    );
  };

  const planeZ = (y: number) => H + y * Math.tan(theta);
  const surfaceZ = (x: number, y: number) => {
    const planar = planeZ(y);
    if (flat) return planar;
    if (params.dishType === "cylindrical") {
      const dy = y - center[1];
      const rest = R * R - dy * dy;
      if (rest <= 0) return planar;
      return Math.min(planar, center[2] - Math.sqrt(rest));
    }
    const dx = x - center[0];
    const dy = y - center[1];
    const rest = R * R - dx * dx - dy * dy;
    if (rest <= 0) return planar;
    return Math.min(planar, center[2] - Math.sqrt(rest));
  };

  return { flat, H, theta, up, down, R, center, cutter, surfaceZ };
}

function minSurface(
  dish: Dish,
  x: number,
  y: number,
  radius: number,
): number {
  const offsets: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [0.7, 0.7],
    [0.7, -0.7],
    [-0.7, 0.7],
    [-0.7, -0.7],
  ];
  let min = Infinity;
  for (const [sx, sy] of offsets) {
    min = Math.min(min, dish.surfaceZ(x + sx * radius * 0.82, y + sy * radius * 0.82));
  }
  return min;
}

function makeCrossStem(
  api: ManifoldToplevel,
  bin: Bin,
  x: number,
  radius: number,
  slotWidth: number,
  slotLength: number,
  stemBottom: number,
  stemTop: number,
): Manifold {
  const height = Math.max(0.4, stemTop - stemBottom);
  const outer = bin.add(
    api.Manifold.cylinder(height, radius, radius, STEM_SEGMENTS, false).translate([
      x,
      0,
      stemBottom,
    ]),
  );
  const holeBottom = stemBottom - 0.15;
  const holeTop = Math.min(stemTop - 0.7, stemTop - 0.35);
  const holeHeight = Math.max(0.2, holeTop - holeBottom);
  const holeCenter = (holeTop + holeBottom) / 2;
  const alongX = bin.add(
    api.Manifold.cube([slotLength, slotWidth, holeHeight + 0.02], true).translate([
      x,
      0,
      holeCenter,
    ]),
  );
  const alongY = bin.add(
    api.Manifold.cube([slotWidth, slotLength, holeHeight + 0.02], true).translate([
      x,
      0,
      holeCenter,
    ]),
  );
  return bin.add(outer.subtract(alongX).subtract(alongY));
}

function makeAlpsStem(
  api: ManifoldToplevel,
  bin: Bin,
  x: number,
  outerLength: number,
  outerWidth: number,
  wall: number,
  clearance: number,
  stemBottom: number,
  stemTop: number,
): Manifold {
  const height = Math.max(0.4, stemTop - stemBottom);
  const safeWall = Math.min(wall, Math.min(outerLength, outerWidth) / 2 - 0.35);
  let innerL = outerLength - 2 * safeWall + clearance;
  let innerW = outerWidth - 2 * safeWall + clearance;
  innerL = Math.min(Math.max(innerL, 0.6), outerLength - 0.35);
  innerW = Math.min(Math.max(innerW, 0.4), outerWidth - 0.3);
  const outerCs = bin.add(roundedRect(api, outerLength, outerWidth, outerWidth / 2 - 0.02, 20));
  const innerCs = bin.add(roundedRect(api, innerL, innerW, innerW / 2 - 0.02, 16));
  const outer = bin.add(outerCs.extrude(height).translate([x, 0, stemBottom]));
  const holeTop = stemTop - 0.7;
  const holeBottom = stemBottom - 0.15;
  const inner = bin.add(
    innerCs.extrude(Math.max(0.2, holeTop - holeBottom)).translate([x, 0, holeBottom]),
  );
  return bin.add(outer.subtract(inner));
}

export function buildKeycap(
  api: ManifoldToplevel,
  params: KeycapParams,
  font: LegendFont | null,
  inspect?: (solid: Manifold) => void,
): BuildResult {
  const warnings: string[] = [];
  const bin = new Bin();
  try {
    if (params.wallThickness < 0.8) {
      warnings.push("壁厚が 0.8mm 未満です。A1 mini の 0.4mm ノズルでは不安定になりやすいです。");
    }
    if (params.engraveDepth > params.wallThickness * 0.85 && params.legend.trim()) {
      warnings.push("彫り深さが壁厚に近いです。天面を貫通する可能性があります。");
    }

    const dish = buildDish(api, bin, params, warnings);
    const theta = dish.theta;
    const extra =
      Math.abs(Math.tan(theta)) * (Math.max(params.bottomDepth, params.topDepth) / 2) +
      params.dishDepth +
      2;
    const tall = dish.H + extra;

    let sideInset = params.wallThickness;
    const minInner = 3;
    if (
      params.bottomWidth - 2 * sideInset < minInner ||
      params.bottomDepth - 2 * sideInset < minInner
    ) {
      sideInset = Math.max(
        0.45,
        Math.min(params.bottomWidth, params.bottomDepth) / 2 - minInner / 2,
      );
      warnings.push("壁厚に対して外形が小さいため、内側の空洞を確保するよう壁を薄くしました。");
    }

    const flanged = params.shellStyle === "flanged";
    const flangeHeight = flanged
      ? Math.min(params.flangeHeight, Math.max(0.7, dish.H - 2.4))
      : 0;
    if (flanged && flangeHeight + 0.05 < params.flangeHeight) {
      warnings.push("フランジが高すぎるため、上段が残る高さに抑えました。");
    }
    const overhangX = flanged ? params.flangeOverhangX : 0;
    const overhangY = flanged ? params.flangeOverhangY : 0;
    const upperWidth = params.bottomWidth - 2 * overhangX;
    const upperDepth = params.bottomDepth - 2 * overhangY;
    if (flanged && (upperWidth < 6 || upperDepth < 6)) {
      warnings.push("フランジの張り出しが大きく、上段が細くなっています。");
    }

    let outer: Manifold;
    if (flanged) {
      const plate = straightPlate(
        api,
        bin,
        params.bottomWidth,
        params.bottomDepth,
        params.flangeCornerRadius,
        0,
        flangeHeight,
      );
      const upper = bin.add(
        taperedBody(
          api,
          bin,
          Math.max(4, upperWidth),
          Math.max(4, upperDepth),
          params.bottomCornerRadius,
          params.topWidth,
          params.topDepth,
          params.topCornerRadius,
          Math.max(1.2, tall - flangeHeight + 0.25),
        ).translate([0, 0, flangeHeight - 0.25]),
      );
      outer = bin.add(plate.add(upper));
    } else {
      outer = taperedBody(
          api,
          bin,
          params.bottomWidth,
          params.bottomDepth,
          params.bottomCornerRadius,
          params.topWidth,
          params.topDepth,
          params.topCornerRadius,
          tall,
        );
    }
    const originOffset = dish.down[2] * dish.H;
    outer = bin.add(outer.trimByPlane(dish.down, originOffset));
    if (!dish.flat) outer = bin.add(outer.subtract(dish.cutter(0)));

    const cavityBottomW = flanged ? Math.max(4, upperWidth) : params.bottomWidth;
    const cavityBottomD = flanged ? Math.max(4, upperDepth) : params.bottomDepth;
    let cavity = taperedBody(
      api,
      bin,
      Math.max(1.2, cavityBottomW - 2 * sideInset),
      Math.max(1.2, cavityBottomD - 2 * sideInset),
      Math.max(0, params.bottomCornerRadius - sideInset),
      Math.max(1.2, params.topWidth - 2 * sideInset),
      Math.max(1.2, params.topDepth - 2 * sideInset),
      Math.max(0, params.topCornerRadius - sideInset),
      tall + 1,
    );
    // The flange stays a solid ledge. The cavity opens through its middle,
    // inset to the inside of the upper body so it does not sever the step.
    cavity = bin.add(cavity.translate([0, 0, -1.2]));
    // Ceiling sits one wall thickness below the tilted top plane.
    const innerPlanePoint: Vec3 = [
      dish.down[0] * params.wallThickness,
      dish.down[1] * params.wallThickness,
      dish.H + dish.down[2] * params.wallThickness,
    ];
    const innerPlaneOffset =
      dish.down[0] * innerPlanePoint[0] +
      dish.down[1] * innerPlanePoint[1] +
      dish.down[2] * innerPlanePoint[2];
    cavity = bin.add(cavity.trimByPlane(dish.down, innerPlaneOffset));
    if (!dish.flat) cavity = bin.add(cavity.subtract(dish.cutter(params.wallThickness)));

    let solid = bin.add(outer.subtract(cavity));

    const spacing = stabilizerSpacing(params.unit);
    const xs = [0, ...(spacing == null ? [] : [-spacing / 2, spacing / 2])];
    const slotWidth = params.stemCrossWidth + params.stemClearance;
    const slotLength = params.stemCrossLength + params.stemClearance;
    const radius = params.stemOuterDiameter / 2;
    if (params.stemType !== "alps" && params.stemOuterDiameter < slotLength + 0.35) {
      warnings.push("ステム外径が十字穴より小さいです。壁が割れ、軸が分かれることがあります。");
    }
    if (spacing != null) {
      const reach = spacing / 2 + (params.stemType === "alps" ? params.stemCrossLength / 2 : radius);
      if (reach > params.bottomWidth / 2 - 0.4) {
        warnings.push(
          `スタビライザー間隔 ${spacing.toFixed(2)}mm が底面からはみ出す可能性があります。`,
        );
      }
    }

    for (const x of xs) {
      const footprint = params.stemType === "alps" ? params.stemCrossLength / 2 : radius;
      const localTop = minSurface(dish, x, 0, footprint) - 0.42;
      const length = Math.max(0.8, params.stemLength + params.stemLengthOffset);
      const stemBottom = localTop - length;
      if (stemBottom < 0.25) {
        warnings.push("ステム先端がスカート底面に近づいています。ベッドに溶着しないか確認してください。");
      }
      const stem =
        params.stemType === "alps"
          ? makeAlpsStem(
              api,
              bin,
              x,
              params.stemCrossLength,
              params.stemOuterDiameter,
              params.stemCrossWidth,
              params.stemClearance,
              stemBottom,
              localTop,
            )
          : makeCrossStem(api, bin, x, radius, slotWidth, slotLength, stemBottom, localTop);
      solid = bin.add(solid.add(stem));
    }

    let homingFoot: Manifold | null = null;
    if (params.homing !== "none") {
      const y = -Math.min(params.topDepth * 0.16, 2.5);
      const proud = params.homing === "bar" ? 0.42 : 0.36;
      if (params.homing === "bar") {
        const length = Math.min(5.6, Math.max(2.6, params.topWidth * 0.28));
        homingFoot = bin.add(
          api.Manifold.cube([length, 0.74, 26], true).translate([0, y, dish.H]),
        );
      } else {
        homingFoot = bin.add(
          api.Manifold.cylinder(26, 0.7, 0.7, 40, true).translate([0, y, dish.H]),
        );
      }
      const band = bin.add(dish.cutter(0.22).subtract(dish.cutter(-proud)));
      const bump = bin.add(band.intersect(homingFoot));
      if (!bump.isEmpty()) solid = bin.add(solid.add(bump));
    }

    if (font && params.legend.trim()) {
      if (font.charToGlyph) {
        const missing = [...params.legend.trim()].filter((ch) => {
          if (/\s/.test(ch)) return false;
          const glyph = font.charToGlyph?.(ch);
          return !glyph || glyph.name === ".notdef" || glyph.unicode == null;
        });
        if (missing.length > 0) {
          warnings.push(
            `このフォントに無い文字があります（${missing.join("")}）。さわらびゴシックを選んでください。`,
          );
        }
      }
      const cs = textCrossSection(
        api,
        font,
        params.legend,
        params.textSize,
        params.legendX,
        params.legendY,
      );
      if (!cs) {
        warnings.push("この文字はフォントから立体にできませんでした。");
      } else {
        bin.add(cs);
        let prism = bin.add(cs.extrude(40, 0, 0, [1, 1], true).translate([0, 0, dish.H - 6]));
        if (homingFoot) prism = bin.add(prism.subtract(homingFoot));
        // Overlap the empty side of the dish so the cut is not coplanar with the top.
        const band = bin.add(
          dish.cutter(params.engraveDepth).subtract(dish.cutter(-0.06)),
        );
        const tool = bin.add(band.intersect(prism));
        if (!tool.isEmpty()) solid = bin.add(solid.subtract(tool));
      }
    }

    const status = solid.status();
    if (status !== "NoError" || solid.isEmpty()) {
      throw new Error(status === "NoError" ? "形状が空になりました" : status);
    }
    if (inspect) inspect(solid);

    const parts = solid.decompose();
    for (const part of parts) bin.add(part);
    const positive = parts.filter((part) => part.volume() > 0.05);
    if (positive.length === 0) throw new Error("形状が空になりました");
    const body = positive.length === 1 ? positive[0] : bin.add(api.Manifold.union(positive));
    const simplified = bin.add(body.simplify(0.001));
    const meshOut = simplified.getMesh();
    const bbox = simplified.boundingBox();
    const volume = simplified.volume();
    const mesh: IndexedMesh = {
      vertProperties: new Float32Array(meshOut.vertProperties),
      triVerts: new Uint32Array(meshOut.triVerts),
      numProp: meshOut.numProp,
    };
    if (positive.length > 1) {
      warnings.push("パーツが複数に分かれています。ステム径や壁厚を見直してください。");
    }
    return {
      mesh,
      bbox,
      volume,
      components: positive.length,
      warnings: [...new Set(warnings)],
      stabSpacing: spacing,
    };
  } finally {
    bin.flush();
  }
}
