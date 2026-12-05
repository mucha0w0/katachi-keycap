import type { CrossSection, Manifold, ManifoldToplevel, Vec3 } from "manifold-3d";
import {
  effectiveStemClearance,
  effectiveWallThickness,
  stabilizerSpacing,
  type KeycapParams,
  type LegendFace,
  type LegendStyle,
  type MeshQuality,
} from "./params";
import type { IndexedMesh } from "./stl";
import { textCrossSection, type LegendFont } from "./text";

export interface DrawnLegend {
  text: string;
  x: number;
  y: number;
  size: number;
  angle: number;
  style: LegendStyle;
  face: LegendFace;
  font: LegendFont;
}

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

const STEM_SEGMENTS = 64;

const QUALITY: Record<MeshQuality, { chord: number; cornerMin: number; dishFacets: number }> = {
  draft: { chord: 0.05, cornerMin: 8, dishFacets: 18 },
  standard: { chord: 0.02, cornerMin: 16, dishFacets: 36 },
  fine: { chord: 0.01, cornerMin: 24, dishFacets: 56 },
};

function quarterSteps(radius: number, quality: MeshQuality): number {
  const spec = QUALITY[quality];
  if (radius < 0.02) return 1;
  const ratio = Math.min(0.5, spec.chord / radius);
  const step = 2 * Math.acos(Math.max(-1, 1 - ratio));
  const byChord = Math.ceil((Math.PI / 2) / Math.max(step, 1e-4));
  return Math.min(96, Math.max(spec.cornerMin, byChord));
}

function circleSegments(radius: number, arc: number, quality: MeshQuality): number {
  const spec = QUALITY[quality];
  const ratio = Math.min(0.5, spec.chord / Math.max(radius, 0.5));
  const step = 2 * Math.acos(Math.max(-1, 1 - ratio));
  const byChord = Math.ceil((2 * Math.PI) / Math.max(step, 1e-4));
  const byArc = Math.ceil((spec.dishFacets * 2 * Math.PI) / Math.max(arc, 0.25));
  return Math.min(640, Math.max(64, byChord, byArc));
}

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

function clampRadius(width: number, depth: number, radius: number): number {
  return Math.min(Math.max(radius, 0), width / 2 - 0.02, depth / 2 - 0.02);
}

/** CCW ring. Flat-side endpoints sit exactly on x=±width/2 and y=±depth/2. */
function profileRing(
  width: number,
  depth: number,
  radius: number,
  cornerSteps: number,
  straightSteps: number,
): Array<[number, number]> {
  const w = Math.max(width, 0.4);
  const d = Math.max(depth, 0.4);
  let r = clampRadius(w, d, radius);
  const hw = w / 2;
  const hd = d / 2;
  let arcSteps = cornerSteps;
  if (r < 0.02) {
    if (cornerSteps <= 1) {
      arcSteps = 1;
      r = 0;
    } else {
      r = clampRadius(w, d, 0.05);
    }
  }
  const corners: Array<[number, number, number]> = [
    [hw - r, hd - r, 0],
    [-(hw - r), hd - r, Math.PI / 2],
    [-(hw - r), -(hd - r), Math.PI],
    [hw - r, -(hd - r), (3 * Math.PI) / 2],
  ];
  const pts: Array<[number, number]> = [];
  for (let k = 0; k < 4; k++) {
    const [cx, cy, a0] = corners[k];
    const next = corners[(k + 1) % 4];
    for (let i = 0; i < arcSteps; i++) {
      if (r < 0.02) {
        pts.push([k === 0 || k === 3 ? hw : -hw, k < 2 ? hd : -hd]);
      } else {
        const a = a0 + (i / arcSteps) * (Math.PI / 2);
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
    }
    const end: [number, number] =
      r < 0.02
        ? [(k + 1) % 4 === 0 || (k + 1) % 4 === 3 ? hw : -hw, (k + 1) % 4 < 2 ? hd : -hd]
        : [next[0] + Math.cos(next[2]) * r, next[1] + Math.sin(next[2]) * r];
    const start = pts[pts.length - 1];
    for (let s = 1; s <= straightSteps; s++) {
      const t = s / (straightSteps + 1);
      pts.push([start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t]);
    }
  }
  return pts;
}

function loft(
  api: ManifoldToplevel,
  bin: Bin,
  bottomW: number,
  bottomD: number,
  bottomR: number,
  topW: number,
  topD: number,
  topR: number,
  z0: number,
  z1: number,
  quality: MeshQuality,
): Manifold {
  const cornerSteps = Math.max(quarterSteps(bottomR, quality), quarterSteps(topR, quality));
  const straightLen = Math.max(
    bottomW - 2 * clampRadius(bottomW, bottomD, bottomR),
    topW - 2 * clampRadius(topW, topD, topR),
    bottomD - 2 * clampRadius(bottomW, bottomD, bottomR),
    topD - 2 * clampRadius(topW, topD, topR),
    0.4,
  );
  const straightSteps = Math.max(1, Math.ceil(straightLen / (quality === "fine" ? 1.1 : 1.6)));
  const bottom = profileRing(bottomW, bottomD, bottomR, cornerSteps, straightSteps);
  const top = profileRing(topW, topD, topR, cornerSteps, straightSteps);
  const count = bottom.length;
  const positions: number[] = [];
  for (const [x, y] of bottom) positions.push(x, y, z0);
  for (const [x, y] of top) positions.push(x, y, z1);
  const indices: number[] = [];
  const addCap = (ring: Array<[number, number]>, offset: number, flip: boolean) => {
    const triangles = api.triangulate([ring]) as Array<[number, number, number]>;
    for (const tri of triangles) {
      const [a, b, c] = tri;
      if (flip) indices.push(offset + c, offset + b, offset + a);
      else indices.push(offset + a, offset + b, offset + c);
    }
  };
  addCap(bottom, 0, true);
  addCap(top, count, false);
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    indices.push(i, j, count + j, i, count + j, count + i);
  }
  const mesh = new api.Mesh({
    numProp: 3,
    vertProperties: new Float32Array(positions),
    triVerts: new Uint32Array(indices),
  });
  return bin.add(new api.Manifold(mesh));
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
  quality: MeshQuality,
): Manifold {
  return loft(
    api,
    bin,
    bottomW,
    bottomD,
    bottomR,
    topW,
    topD,
    topR,
    0,
    Math.max(height, 0.2),
    quality,
  );
}

function straightPlate(
  api: ManifoldToplevel,
  bin: Bin,
  width: number,
  depth: number,
  radius: number,
  z0: number,
  z1: number,
  quality: MeshQuality,
): Manifold {
  return loft(
    api,
    bin,
    width,
    depth,
    radius,
    width,
    depth,
    radius,
    z0,
    Math.max(z1, z0 + 0.15),
    quality,
  );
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

  const halfChord = Math.min(chord / 2, Math.max(R - 1e-4, 0));
  const arc = R > 0 ? 2 * Math.asin(halfChord / R) : 0;
  const segments = circleSegments(Math.max(R, 1), arc, params.meshQuality);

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
  holeTop: number,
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
  const clampedHoleTop = Math.min(holeTop, stemTop - 0.3);
  const hole = crossHole(api, bin, x, slotWidth, slotLength, holeBottom, clampedHoleTop);
  return bin.add(outer.subtract(hole));
}

/** Radial gap between the switch-cylinder bore and the post that holds the cross. */
const FILLED_POST_GAP = 0.4;
const FILLED_POST_TIP_WALL = 0.3;
const FILLED_POST_MIN_GAP = 0.2;

export function filledPostRadius(outerRadius: number, slotLength: number): number {
  const cover = slotLength / 2 + FILLED_POST_TIP_WALL;
  const gapped = outerRadius - FILLED_POST_GAP;
  return Math.min(Math.max(gapped, cover), outerRadius - FILLED_POST_MIN_GAP);
}

function cylinderHole(
  api: ManifoldToplevel,
  bin: Bin,
  x: number,
  radius: number,
  z0: number,
  z1: number,
): Manifold {
  const height = Math.max(0.2, z1 - z0);
  return bin.add(
    api.Manifold.cylinder(height, radius, radius, STEM_SEGMENTS, false).translate([x, 0, z0]),
  );
}

function crossHole(
  api: ManifoldToplevel,
  bin: Bin,
  x: number,
  slotWidth: number,
  slotLength: number,
  z0: number,
  z1: number,
): Manifold {
  const holeHeight = Math.max(0.2, z1 - z0);
  const holeCenter = (z0 + z1) / 2;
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
  return bin.add(alongX.add(alongY));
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
  holeTop: number,
): Manifold {
  const height = Math.max(0.4, stemTop - stemBottom);
  const outerCs = bin.add(roundedRect(api, outerLength, outerWidth, outerWidth / 2 - 0.02, 20));
  const outer = bin.add(outerCs.extrude(height).translate([x, 0, stemBottom]));
  const holeBottom = stemBottom - 0.15;
  const clampedHoleTop = Math.min(holeTop, stemTop - 0.3);
  const inner = alpsHole(
    api,
    bin,
    x,
    outerLength,
    outerWidth,
    wall,
    clearance,
    holeBottom,
    clampedHoleTop,
  );
  return bin.add(outer.subtract(inner));
}

function alpsHole(
  api: ManifoldToplevel,
  bin: Bin,
  x: number,
  outerLength: number,
  outerWidth: number,
  wall: number,
  clearance: number,
  z0: number,
  z1: number,
): Manifold {
  const safeWall = Math.min(wall, Math.min(outerLength, outerWidth) / 2 - 0.35);
  let innerL = outerLength - 2 * safeWall + clearance;
  let innerW = outerWidth - 2 * safeWall + clearance;
  innerL = Math.min(Math.max(innerL, 0.6), outerLength - 0.35);
  innerW = Math.min(Math.max(innerW, 0.4), outerWidth - 0.3);
  const innerCs = bin.add(roundedRect(api, innerL, innerW, innerW / 2 - 0.02, 16));
  return bin.add(innerCs.extrude(Math.max(0.2, z1 - z0)).translate([x, 0, z0]));
}

function weldNeedles(api: ManifoldToplevel, solid: Manifold, tolerance: number): Manifold {
  const src = solid.getMesh();
  const stride = src.numProp;
  const pos = src.vertProperties;
  const idx = src.triVerts;
  const buckets = new Map<string, number[]>();
  const remap = new Uint32Array(pos.length / stride);
  const welded: number[] = [];
  let maxAbsX = 0;
  let maxAbsY = 0;
  for (let i = 0; i < remap.length; i++) {
    maxAbsX = Math.max(maxAbsX, Math.abs(pos[i * stride]));
    maxAbsY = Math.max(maxAbsY, Math.abs(pos[i * stride + 1]));
  }
  const pullsFootprint = (a: number, b: number, limit: number) =>
    Math.abs(a) > limit - 1e-4 && Math.abs(b) < Math.abs(a) - 1e-4;
  const bucketKey = (x: number, y: number, z: number) =>
    `${Math.floor(x / tolerance)},${Math.floor(y / tolerance)},${Math.floor(z / tolerance)}`;
  for (let i = 0; i < remap.length; i++) {
    const x = pos[i * stride];
    const y = pos[i * stride + 1];
    const z = pos[i * stride + 2];
    const cx = Math.floor(x / tolerance);
    const cy = Math.floor(y / tolerance);
    const cz = Math.floor(z / tolerance);
    let id = -1;
    for (let dx = -1; dx <= 1 && id < 0; dx++) {
      for (let dy = -1; dy <= 1 && id < 0; dy++) {
        for (let dz = -1; dz <= 1 && id < 0; dz++) {
          const list = buckets.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!list) continue;
          for (const candidate of list) {
            const ox = welded[candidate * 3];
            const oy = welded[candidate * 3 + 1];
            const oz = welded[candidate * 3 + 2];
            if (
              Math.hypot(ox - x, oy - y, oz - z) <= tolerance &&
              !pullsFootprint(x, ox, maxAbsX) &&
              !pullsFootprint(ox, x, maxAbsX) &&
              !pullsFootprint(y, oy, maxAbsY) &&
              !pullsFootprint(oy, y, maxAbsY)
            ) {
              id = candidate;
              break;
            }
          }
        }
      }
    }
    if (id < 0) {
      id = welded.length / 3;
      welded.push(x, y, z);
      const key = bucketKey(x, y, z);
      const list = buckets.get(key);
      if (list) list.push(id);
      else buckets.set(key, [id]);
    }
    remap[i] = id;
  }
  const tris: number[] = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = remap[idx[t]];
    const b = remap[idx[t + 1]];
    const c = remap[idx[t + 2]];
    if (a === b || b === c || c === a) continue;
    tris.push(a, b, c);
  }
  try {
    const cleaned = new api.Manifold(
      new api.Mesh({
        numProp: 3,
        vertProperties: new Float32Array(welded),
        triVerts: new Uint32Array(tris),
      }),
    );
    const exported = cleaned.getMesh();
    if (cleaned.isEmpty() || cleaned.status() !== "NoError" || !indexedMeshIsWatertight(exported)) {
      cleaned.delete();
      return solid;
    }
    return cleaned;
  } catch {
    return solid;
  }
}

function indexedMeshIsWatertight(mesh: { vertProperties: Float32Array; triVerts: Uint32Array; numProp: number }): boolean {
  const { triVerts: idx, vertProperties: pos, numProp } = mesh;
  const map = new Map<string, number>();
  const welded: number[] = [];
  const at = (vertex: number) => {
    const x = pos[vertex * numProp];
    const y = pos[vertex * numProp + 1];
    const z = pos[vertex * numProp + 2];
    const key = `${x},${y},${z}`;
    let id = map.get(key);
    if (id === undefined) {
      id = welded.length / 3;
      map.set(key, id);
      welded.push(x, y, z);
    }
    return id;
  };
  const edges = new Map<string, number>();
  const edgeKey = (i: number, j: number) => (i < j ? `${i}|${j}` : `${j}|${i}`);
  for (let t = 0; t < idx.length; t += 3) {
    const tri = [at(idx[t]), at(idx[t + 1]), at(idx[t + 2])];
    if (tri[0] === tri[1] || tri[1] === tri[2] || tri[2] === tri[0]) return false;
    for (let e = 0; e < 3; e++) {
      const edge = edgeKey(tri[e], tri[(e + 1) % 3]);
      edges.set(edge, (edges.get(edge) ?? 0) + 1);
    }
  }
  for (const count of edges.values()) {
    if (count !== 2) return false;
  }
  return idx.length > 0;
}

export function buildKeycap(
  api: ManifoldToplevel,
  params: KeycapParams,
  font: LegendFont | null,
  inspect?: (solid: Manifold) => void,
  legends?: DrawnLegend[] | null,
): BuildResult {
  const warnings: string[] = [];
  const bin = new Bin();
  const wall = effectiveWallThickness(params);
  try {
    if (wall < 0.8) {
      warnings.push("壁厚が 0.8mm 未満です。A1 mini の 0.4mm ノズルでは不安定になりやすいです。");
    }
    if (params.engraveDepth > wall * 0.85 && params.legend.trim()) {
      warnings.push("彫り深さが壁厚に近いです。天面を貫通する可能性があります。");
    }

    const dish = buildDish(api, bin, params, warnings);
    const theta = dish.theta;
    const extra =
      Math.abs(Math.tan(theta)) * (Math.max(params.bottomDepth, params.topDepth) / 2) +
      params.dishDepth +
      2;
    const tall = dish.H + extra;

    let sideInset = wall;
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
        params.meshQuality,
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
          params.meshQuality,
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
          params.meshQuality,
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
      params.meshQuality,
    );
    // The flange stays a solid ledge. The cavity opens through its middle,
    // inset to the inside of the upper body so it does not sever the step.
    cavity = bin.add(cavity.translate([0, 0, -1.2]));
    // Ceiling sits one wall thickness below the tilted top plane.
    const innerPlanePoint: Vec3 = [
      dish.down[0] * wall,
      dish.down[1] * wall,
      dish.H + dish.down[2] * wall,
    ];
    const innerPlaneOffset =
      dish.down[0] * innerPlanePoint[0] +
      dish.down[1] * innerPlanePoint[1] +
      dish.down[2] * innerPlanePoint[2];
    cavity = bin.add(cavity.trimByPlane(dish.down, innerPlaneOffset));
    if (!dish.flat) cavity = bin.add(cavity.subtract(dish.cutter(wall)));

    // Filling keeps the switch-body pocket below the socket and closes the
    // void from the outer wall up to the stem hole.
    let solid: Manifold;
    if (params.fillInterior) {
      const floor = Math.max(0, params.socketHeight);
      const pocketHeight = floor + 2;
      const pocketSlab = bin.add(
        api.Manifold.cube([400, 400, pocketHeight], true).translate([0, 0, floor - pocketHeight / 2]),
      );
      const pocket = bin.add(cavity.intersect(pocketSlab));
      solid = bin.add(outer.subtract(pocket));
      if (floor < 0.8) {
        warnings.push(
          "中を埋めるとスイッチの胴はソケット高さまでしか入りません。底面からソケットを上げてください。",
        );
      }
    } else {
      solid = bin.add(outer.subtract(cavity));
    }

    const spacing = params.stabilizers ? stabilizerSpacing(params.unit) : null;
    const xs = [0, ...(spacing == null ? [] : [-spacing / 2, spacing / 2])];
    const clearance = effectiveStemClearance(params);
    const slotWidth = params.stemCrossWidth + clearance;
    const slotLength = params.stemCrossLength + clearance;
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
      const ceiling = minSurface(dish, x, 0, footprint) - 0.15;
      const length = Math.max(0.8, params.stemLength + params.stemLengthOffset);
      const stemBottom = params.socketHeight + 0.15;
      const holeTop = stemBottom + length;
      const stemTop = Math.max(ceiling, holeTop + 0.45);
      if (ceiling < holeTop + 0.2) {
        warnings.push("高さが低く、ステムが天面に届いています。");
      }
      if (stemBottom < 0.3) {
        warnings.push("ステム先端がスカート底面に近づいています。ベッドに溶着しないか確認してください。");
      }
      if (params.fillInterior) {
        // Bore for the switch's outer cylinder, then a post inside it with the cross hole.
        const openBottom = Math.min(stemBottom - 0.15, params.socketHeight - 0.5);
        const clampedHoleTop = Math.min(holeTop, stemTop - 0.3);
        if (params.stemType === "alps") {
          const hole = alpsHole(
            api,
            bin,
            x,
            params.stemCrossLength,
            params.stemOuterDiameter,
            params.stemCrossWidth,
            clearance,
            openBottom,
            clampedHoleTop,
          );
          solid = bin.add(solid.subtract(hole));
        } else {
          const outerR = (params.stemOuterDiameter + clearance) / 2;
          const postR = filledPostRadius(outerR, slotLength);
          const bore = cylinderHole(api, bin, x, outerR, openBottom, clampedHoleTop);
          solid = bin.add(solid.subtract(bore));
          const post = cylinderHole(api, bin, x, postR, params.socketHeight, clampedHoleTop + 0.35);
          solid = bin.add(solid.add(post));
          const cross = crossHole(api, bin, x, slotWidth, slotLength, openBottom, clampedHoleTop);
          solid = bin.add(solid.subtract(cross));
        }
      } else {
        const stem =
          params.stemType === "alps"
            ? makeAlpsStem(
                api,
                bin,
                x,
                params.stemCrossLength,
                params.stemOuterDiameter,
                params.stemCrossWidth,
                clearance,
                stemBottom,
                stemTop,
                holeTop,
              )
            : makeCrossStem(
                api,
                bin,
                x,
                radius,
                slotWidth,
                slotLength,
                stemBottom,
                stemTop,
                holeTop,
              );
        solid = bin.add(solid.add(stem));
      }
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

    const drawn: DrawnLegend[] =
      legends ??
      (font && params.legend.trim()
        ? [
            {
              text: params.legend,
              x: params.legendX,
              y: params.legendY,
              size: params.textSize,
              angle: params.legendAngle,
              style: params.legendStyle,
              face: params.legendFace,
              font,
            },
          ]
        : []);

    for (const item of drawn) {
      const text = item.text.trim();
      if (!text) continue;
      if (item.font.charToGlyph) {
        const missing = [...text].filter((ch) => {
          if (/\s/.test(ch)) return false;
          const glyph = item.font.charToGlyph?.(ch);
          return !glyph || glyph.name === ".notdef" || glyph.unicode == null;
        });
        if (missing.length > 0) {
          warnings.push(`このフォントに無い文字があります（${missing.join("")}）。`);
        }
      }
      const cs = textCrossSection(
        api,
        item.font,
        text,
        item.size,
        item.face === "front" ? 0 : item.x,
        item.face === "front" ? 0 : item.y,
        item.angle,
      );
      if (!cs) {
        warnings.push("この文字はフォントから立体にできませんでした。");
        continue;
      }
      bin.add(cs);
      const emboss = item.style === "emboss";
      const depth = params.engraveDepth;
      let tool: Manifold;
      if (item.face === "front") {
        const z = Math.min(Math.max(1.4, params.height * 0.42), params.height - 1.1);
        const along = z / Math.max(params.height, 1);
        const frontY = -((1 - along) * params.bottomDepth + along * params.topDepth) / 2;
        const prism = bin.add(
          cs
            .extrude(14, 0, 0, [1, 1], true)
            .rotate([-90, 0, 0])
            .translate([item.x, frontY, z + item.y * 0.35]),
        );
        const y0 = emboss ? frontY - depth : frontY - 0.35;
        const y1 = emboss ? frontY + 0.2 : frontY + depth;
        const slab = bin.add(
          api.Manifold.cube([90, Math.max(0.2, y1 - y0), 28], true).translate([
            item.x,
            (y0 + y1) / 2,
            z + item.y * 0.35,
          ]),
        );
        tool = bin.add(prism.intersect(slab));
      } else {
        let prism = bin.add(cs.extrude(40, 0, 0, [1, 1], true).translate([0, 0, dish.H - 6]));
        if (homingFoot) prism = bin.add(prism.subtract(homingFoot));
        const band = bin.add(
          emboss
            ? dish.cutter(0.08).subtract(dish.cutter(-depth))
            : dish.cutter(depth).subtract(dish.cutter(-0.06)),
        );
        tool = bin.add(band.intersect(prism));
      }
      if (!tool.isEmpty()) {
        solid = bin.add(emboss ? solid.add(tool) : solid.subtract(tool));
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
    const welded = weldNeedles(api, body, 0.012);
    const simplified = welded === body ? body : bin.add(welded);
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
