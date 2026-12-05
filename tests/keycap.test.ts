import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { Manifold, ManifoldToplevel, Vec3 } from "manifold-3d";
import { buildKeycap, filledPostRadius } from "../lib/keycap/geometry";
import { KEYCAP_TEMPLATES, matchingTemplate, paramsMatch } from "../lib/keycap/templates";
import {
  applyProfile,
  applyRow,
  applyStem,
  applyUnit,
  defaultParams,
  effectiveStemClearance,
  effectiveWallThickness,
  paramsFromJson,
  paramsFromQuery,
  paramsToJson,
  paramsToQuery,
  type KeycapParams,
} from "../lib/keycap/params";
import { meshToBinaryStl, readBinaryStl } from "../lib/keycap/stl";
import { meshTo3mf } from "../lib/keycap/threemf";
import { fontFromBuffer, type LegendFont } from "../lib/keycap/text";
import { getManifold } from "../lib/manifold";
import { analyzeManifoldMesh } from "./mesh-check";

let api: ManifoldToplevel;
let lato: LegendFont;
let sawarabi: LegendFont;

function loadFont(file: string): LegendFont {
  const buf = readFileSync(join(process.cwd(), "public/fonts", file));
  const copy = new ArrayBuffer(buf.byteLength);
  new Uint8Array(copy).set(buf);
  return fontFromBuffer(copy);
}

function gapAroundZero(solid: Manifold, from: Vec3, to: Vec3, axis: 0 | 1 | 2): number | null {
  const hits = solid.rayCast(from, to);
  const coords = hits.map((hit) => hit.position[axis]).sort((a, b) => a - b);
  for (let i = 0; i < coords.length - 1; i++) {
    if (coords[i] <= 0 && coords[i + 1] >= 0) return coords[i + 1] - coords[i];
  }
  return null;
}

function build(params: KeycapParams, font: LegendFont | null = null, inspect?: (m: Manifold) => void) {
  return buildKeycap(api, params, font, inspect);
}

function checksum(params: KeycapParams, font: LegendFont | null = null): number {
  const { mesh, volume, bbox } = build(params, font);
  const span =
    bbox.max[0] -
    bbox.min[0] +
    (bbox.max[1] - bbox.min[1]) * 3 +
    (bbox.max[2] - bbox.min[2]) * 7;
  let abs = 0;
  const stride = mesh.numProp;
  for (let i = 0; i < mesh.vertProperties.length; i += stride) {
    abs += Math.abs(mesh.vertProperties[i]) + Math.abs(mesh.vertProperties[i + 1]);
  }
  return volume * 10 + span * 100 + abs * 0.001;
}

beforeAll(async () => {
  api = await getManifold();
  lato = loadFont("Lato-Regular.ttf");
  sawarabi = loadFont("SawarabiGothic-Regular.ttf");
});

describe("default 1U Cherry MX", () => {
  it("is a single watertight solid with a sane envelope and MX slot", () => {
    const params = defaultParams();
    let slotLength = 0;
    let slotWidth = 0;
    const result = build(params, null, (solid) => {
      const clearance = effectiveStemClearance(params);
      const expectedLength = params.stemCrossLength + clearance;
      const expectedWidth = params.stemCrossWidth + clearance;
      const xProbe = (expectedWidth / 2 + expectedLength / 2) / 2;
      for (let z = 2; z <= 7.2; z += 0.2) {
        const lengthGap = gapAroundZero(solid, [-6, 0, z], [6, 0, z], 0);
        const widthGap = gapAroundZero(solid, [xProbe, -5, z], [xProbe, 5, z], 1);
        if (lengthGap && Math.abs(lengthGap - expectedLength) < Math.abs(slotLength - expectedLength)) {
          slotLength = lengthGap;
        }
        if (widthGap && Math.abs(widthGap - expectedWidth) < Math.abs(slotWidth - expectedWidth)) {
          slotWidth = widthGap;
        }
      }
    });

    const [min, max] = [result.bbox.min, result.bbox.max];
    const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    const report = analyzeManifoldMesh(result.mesh.vertProperties, result.mesh.triVerts);
    const stl = readBinaryStl(meshToBinaryStl(result.mesh));
    const stlReport = analyzeManifoldMesh(stl.positions, stl.indices);

    console.log(
      JSON.stringify(
        {
          size: size.map((n) => Number(n.toFixed(3))),
          z: [Number(min[2].toFixed(3)), Number(max[2].toFixed(3))],
          volume: Number(result.volume.toFixed(2)),
          triangles: report.triangles,
          components: result.components,
          slotLength: Number(slotLength.toFixed(3)),
          slotWidth: Number(slotWidth.toFixed(3)),
          warnings: result.warnings,
        },
        null,
        2,
      ),
    );

    expect(result.components).toBe(1);
    expect(report.watertight).toBe(true);
    expect(report.volume).toBeGreaterThan(0);
    expect(stlReport.watertight).toBe(true);
    expect(stlReport.volume).toBeCloseTo(report.volume, 1);
    expect(size[0]).toBeGreaterThan(17.7);
    expect(size[0]).toBeLessThan(18.3);
    expect(size[1]).toBeGreaterThan(17.7);
    expect(size[1]).toBeLessThan(18.3);
    expect(min[2]).toBeGreaterThan(-0.05);
    expect(min[2]).toBeLessThan(0.05);
    expect(max[2]).toBeGreaterThan(9.3);
    expect(max[2]).toBeLessThan(11.2);
    const bboxVolume = size[0] * size[1] * size[2];
    expect(result.volume).toBeGreaterThan(350);
    expect(result.volume).toBeLessThan(bboxVolume * 0.62);
    expect(slotLength).toBeGreaterThan(3.9);
    expect(slotLength).toBeLessThan(4.4);
    expect(slotWidth).toBeGreaterThan(1.2);
    expect(slotWidth).toBeLessThan(1.5);
    expect(Math.abs(slotLength - (4 + 0.15))).toBeLessThan(0.12);
    expect(Math.abs(slotWidth - (1.17 + 0.15))).toBeLessThan(0.12);
  });
});

describe("variants stay manifold", () => {
  const cases: Array<[string, KeycapParams]> = [
    ["choc", applyStem(defaultParams(), "choc")],
    ["alps", applyStem(defaultParams(), "alps")],
    ["2U mx", applyUnit(defaultParams(), 2)],
    ["6.25U spacebar", applyUnit(defaultParams(), 6.25)],
    ["7U", applyUnit(defaultParams(), 7)],
    ["DSA", applyProfile(defaultParams(), "dsa")],
    ["XDA", applyProfile(defaultParams(), "xda")],
    ["SA", applyProfile(defaultParams(), "sa")],
    ["OEM", applyProfile(defaultParams(), "oem")],
    ["flat dish", { ...defaultParams(), dishType: "flat", dishDepth: 0 }],
    ["spherical", { ...defaultParams(), dishType: "spherical", dishDepth: 1.2 }],
    ["homing bar", { ...defaultParams(), homing: "bar" }],
    ["homing dot", { ...defaultParams(), homing: "dot" }],
    ["legend A", { ...defaultParams(), legend: "A", fontId: "lato" }],
    ["legend あ", { ...defaultParams(), legend: "あ", fontId: "sawarabi" }],
    ["legend and homing", { ...defaultParams(), legend: "F", homing: "bar", fontId: "lato" }],
  ];

  it.each(cases)("%s exports a single watertight STL", (_name, params) => {
    const font = !params.legend.trim() ? null : params.fontId === "sawarabi" ? sawarabi : lato;
    const result = build(params, font);
    const stl = readBinaryStl(meshToBinaryStl(result.mesh));
    const report = analyzeManifoldMesh(stl.positions, stl.indices);
    expect(result.components).toBe(1);
    expect(report.watertight).toBe(true);
    expect(report.volume).toBeGreaterThan(100);
    expect(result.warnings.filter((w) => w.includes("分かれ"))).toEqual([]);
  });
});

describe("parameters change the solid", () => {
  it("moves when each numeric parameter moves", () => {
    const base = defaultParams();
    const deltas: Partial<Record<keyof KeycapParams, number>> = {
      topTilt: 4,
      bottomWidth: 1.2,
      bottomDepth: 1,
      topWidth: 1,
      topDepth: 1,
      topCornerRadius: 0.8,
      bottomCornerRadius: 0.6,
      height: 1.5,
      wallThickness: 0.35,
      wallThinness: 40,
      dishDepth: 0.45,
      topSurfaceOffset: 0.8,
      stemCrossWidth: 0.2,
      stemCrossLength: 0.35,
      stemOuterDiameter: 0.6,
      stemClearance: 0.12,
      stemLength: 0.8,
      stemLengthOffset: 0.7,
    };
    const baseSum = checksum(base);
    for (const [key, delta] of Object.entries(deltas) as Array<[keyof KeycapParams, number]>) {
      const next = { ...base, [key]: (base[key] as number) + delta };
      const sum = checksum(next);
      expect(Math.abs(sum - baseSum), key).toBeGreaterThan(0.05);
    }
  });

  it("reacts to unit, profile, stem, dish, and homing", () => {
    const base = defaultParams();
    const baseSum = checksum(base);
    expect(Math.abs(checksum(applyUnit(base, 2)) - baseSum)).toBeGreaterThan(1);
    expect(Math.abs(checksum(applyProfile(base, "dsa")) - baseSum)).toBeGreaterThan(1);
    expect(Math.abs(checksum(applyProfile(base, "sa")) - baseSum)).toBeGreaterThan(1);
    expect(Math.abs(checksum(applyStem(base, "choc")) - baseSum)).toBeGreaterThan(0.05);
    expect(Math.abs(checksum(applyStem(base, "alps")) - baseSum)).toBeGreaterThan(0.05);
    expect(Math.abs(checksum({ ...base, dishType: "flat" }) - baseSum)).toBeGreaterThan(0.5);
    expect(Math.abs(checksum({ ...base, dishType: "spherical" }) - baseSum)).toBeGreaterThan(0.2);
    expect(Math.abs(checksum({ ...base, homing: "bar" }) - baseSum)).toBeGreaterThan(0.05);
    expect(Math.abs(checksum({ ...base, homing: "dot" }) - baseSum)).toBeGreaterThan(0.05);
  });

  it("engraves latin and japanese legends", () => {
    const base = defaultParams();
    const plain = build(base).volume;
    const letter = build({ ...base, legend: "A", fontId: "lato" }, lato).volume;
    const kana = build({ ...base, legend: "あ", fontId: "sawarabi" }, sawarabi).volume;
    const mono = checksum({ ...base, legend: "A", fontId: "space-mono" }, loadFont("SpaceMono-Regular.ttf"));
    const sans = checksum({ ...base, legend: "A", fontId: "lato" }, lato);
    expect(letter).toBeLessThan(plain - 0.05);
    expect(kana).toBeLessThan(plain - 0.05);
    expect(Math.abs(mono - sans)).toBeGreaterThan(0.05);
    const shifted = checksum({ ...base, legend: "W", legendX: 2.5, fontId: "lato" }, lato);
    const centered = checksum({ ...base, legend: "W", legendX: 0, fontId: "lato" }, lato);
    expect(Math.abs(shifted - centered)).toBeGreaterThan(0.05);
    const raised = checksum({ ...base, legend: "W", legendY: 2, fontId: "lato" }, lato);
    expect(Math.abs(raised - centered)).toBeGreaterThan(0.02);
    const deeper = build({ ...base, legend: "A", engraveDepth: 0.8, fontId: "lato" }, lato).volume;
    expect(deeper).toBeLessThan(letter - 0.02);
  });

  it("adds stabilizer stems only on long keys", () => {
    const wide = applyUnit(defaultParams(), 6.25);
    const unstabilized = { ...wide, unit: 1 };
    const withStabs = build(wide).volume;
    const without = build(unstabilized).volume;
    expect(withStabs).toBeGreaterThan(without + 10);
    expect(build(wide).stabSpacing).toBe(100);
    expect(build(applyUnit(defaultParams(), 2)).stabSpacing).toBe(23.8);
    expect(build(defaultParams()).stabSpacing).toBeNull();
  });
});

describe("flanged shell", () => {
  const flanged = {
    ...defaultParams(),
    shellStyle: "flanged" as const,
    flangeHeight: 1.4,
    flangeOverhangX: 1.8,
    flangeOverhangY: 1.6,
    flangeCornerRadius: 1.4,
  };

  it("keeps a wide skirt under a smaller body and stays watertight", () => {
    let skirt = 0;
    let body = 0;
    const result = build(flanged, null, (solid) => {
      const low = solid.slice(0.45);
      const high = solid.slice(flanged.flangeHeight + 1.1);
      const lowBounds = low.bounds();
      const highBounds = high.bounds();
      skirt = lowBounds.max[0] - lowBounds.min[0];
      body = highBounds.max[0] - highBounds.min[0];
      low.delete();
      high.delete();
    });
    const stl = readBinaryStl(meshToBinaryStl(result.mesh));
    const report = analyzeManifoldMesh(stl.positions, stl.indices);
    expect(result.components).toBe(1);
    expect(report.watertight).toBe(true);
    expect(skirt).toBeGreaterThan(17.5);
    expect(body).toBeLessThan(skirt - 2);
    expect(result.bbox.max[2] - result.bbox.min[2]).toBeGreaterThan(9);
  });

  it.each([
    ["2U", { ...flanged, ...{ unit: 2, bottomWidth: 37.05, topWidth: 31.25 } }],
    ["6.25U", { ...flanged, unit: 6.25, bottomWidth: 118.013, topWidth: 112.213 }],
    ["choc", { ...applyStem(flanged, "choc"), height: 6.6, stemLength: 3 }],
    ["spherical homing", { ...flanged, dishType: "spherical" as const, dishDepth: 0.9, homing: "bar" as const }],
    ["legend", { ...flanged, legend: "A", fontId: "lato" as const }],
  ] as const)("%s stays one watertight solid", (_name, params) => {
    const font = params.legend.trim() ? lato : null;
    const result = build(params, font);
    const report = analyzeManifoldMesh(
      readBinaryStl(meshToBinaryStl(result.mesh)).positions,
      readBinaryStl(meshToBinaryStl(result.mesh)).indices,
    );
    expect(result.components).toBe(1);
    expect(report.watertight).toBe(true);
  });

  it("changes when the ledge or flange height changes", () => {
    const baseVolume = build(flanged).volume;
    expect(Math.abs(build({ ...flanged, flangeOverhangX: 2.8 }).volume - baseVolume)).toBeGreaterThan(1);
    expect(Math.abs(build({ ...flanged, flangeHeight: 2.2 }).volume - baseVolume)).toBeGreaterThan(1);
    expect(Math.abs(build({ ...flanged, flangeCornerRadius: 3.2 }).volume - baseVolume)).toBeGreaterThan(0.2);
  });
});

describe("template footprints", () => {
  it.each(KEYCAP_TEMPLATES)("$label matches its intended width and depth", (template) => {
    const font = !template.params.legend.trim()
      ? null
      : template.params.fontId === "sawarabi"
        ? sawarabi
        : lato;
    const result = build(template.params, font);
    const width = result.bbox.max[0] - result.bbox.min[0];
    const depth = result.bbox.max[1] - result.bbox.min[1];
    const expectedW = Math.max(template.params.bottomWidth, template.params.topWidth);
    const expectedD = Math.max(template.params.bottomDepth, template.params.topDepth);
    expect(Math.abs(width - expectedW), `${template.id} width ${width.toFixed(4)}`).toBeLessThan(0.03);
    expect(Math.abs(depth - expectedD), `${template.id} depth ${depth.toFixed(4)}`).toBeLessThan(0.03);
  });
});

describe("templates", () => {
  it("uses Cherry 1U MX as the default kit", () => {
    const cherry = KEYCAP_TEMPLATES.find((template) => template.id === "cherry-1u-mx");
    expect(cherry).toBeTruthy();
    expect(paramsMatch(cherry!.params, defaultParams())).toBe(true);
    expect(matchingTemplate(defaultParams())?.id).toBe("cherry-1u-mx");
    expect(matchingTemplate({ ...defaultParams(), height: 10 })).toBeUndefined();
  });

  it.each(KEYCAP_TEMPLATES)("$label exports a watertight STL", (template) => {
    const font = !template.params.legend.trim()
      ? null
      : template.params.fontId === "sawarabi"
        ? sawarabi
        : lato;
    const result = build(template.params, font);
    const stl = readBinaryStl(meshToBinaryStl(result.mesh));
    const report = analyzeManifoldMesh(stl.positions, stl.indices);
    expect(result.components, template.id).toBe(1);
    expect(report.watertight, template.id).toBe(true);
    expect(report.volume).toBeGreaterThan(100);
    expect(result.warnings.filter((warning) => warning.includes("分かれ"))).toEqual([]);
  });
});

function watertight(params: KeycapParams, font: LegendFont | null = null) {
  const result = build(params, font);
  const stl = readBinaryStl(meshToBinaryStl(result.mesh));
  const report = analyzeManifoldMesh(stl.positions, stl.indices);
  expect(report.watertight, result.warnings.join(" / ")).toBe(true);
  expect(result.components).toBe(1);
  return result;
}

describe("row sculpt", () => {
  it("raises sculpted profiles on R1 and keeps stem and legend", () => {
    for (const profile of ["cherry", "oem", "sa"] as const) {
      const seeded = {
        ...applyProfile({ ...defaultParams(), legend: "Esc", stemType: "choc" as const }, profile),
        row: "r3" as const,
      };
      const home = applyRow(seeded, "r3");
      const number = applyRow(home, "r1");
      expect(number.height).toBeGreaterThan(home.height);
      expect(number.topTilt).toBeGreaterThan(home.topTilt);
      expect(number.stemType).toBe("choc");
      expect(number.legend).toBe("Esc");
      const homeMesh = watertight(home);
      const numberMesh = watertight(number);
      const homeSpan = homeMesh.bbox.max[2] - homeMesh.bbox.min[2];
      const numberSpan = numberMesh.bbox.max[2] - numberMesh.bbox.min[2];
      expect(numberSpan).toBeGreaterThan(homeSpan);
    }
    const dsa = applyProfile({ ...defaultParams(), legend: "A", stemType: "alps" as const }, "dsa");
    const shifted = applyRow(dsa, "r1");
    expect(shifted.height).toBe(applyRow(dsa, "r3").height);
    expect(shifted.row).toBe("r1");
    expect(shifted.legend).toBe("A");
    expect(shifted.stemType).toBe("alps");
  });
});

describe("stabilizer toggle", () => {
  it("omits side stems when turned off", () => {
    const wide = applyUnit(defaultParams(), 2);
    const on = watertight(wide);
    const off = watertight({ ...wide, stabilizers: false });
    expect(on.stabSpacing).toBe(23.8);
    expect(off.stabSpacing).toBeNull();
    expect(off.volume).toBeLessThan(on.volume - 5);
  });
});

describe("legend styles", () => {
  it("embosses, rotates, and moves onto the front face", () => {
    const base = { ...defaultParams(), legend: "A", fontId: "lato" as const };
    const plain = build(defaultParams()).volume;
    const engraved = watertight(base, lato);
    const embossed = watertight({ ...base, legendStyle: "emboss" }, lato);
    const front = watertight({ ...base, legendFace: "front" }, lato);
    expect(engraved.volume).toBeLessThan(plain - 0.05);
    expect(embossed.volume).toBeGreaterThan(plain + 0.02);
    expect(Math.abs(front.volume - engraved.volume)).toBeGreaterThan(0.02);
    expect(Math.abs(checksum({ ...base, legendAngle: 90 }, lato) - checksum(base, lato))).toBeGreaterThan(0.01);
  });
});

describe("3mf export", () => {
  it("writes a millimeter mesh", () => {
    const result = build(defaultParams());
    const bytes = meshTo3mf(result.mesh);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('unit="millimeter"');
    const match = text.match(/x="(-?\d+(?:\.\d+)?)" y="(-?\d+(?:\.\d+)?)" z="(-?\d+(?:\.\d+)?)"/);
    expect(match).toBeTruthy();
    const x = Number(match![1]);
    const y = Number(match![2]);
    const z = Number(match![3]);
    expect(x).toBeGreaterThanOrEqual(result.bbox.min[0] - 0.01);
    expect(x).toBeLessThanOrEqual(result.bbox.max[0] + 0.01);
    expect(y).toBeGreaterThanOrEqual(result.bbox.min[1] - 0.01);
    expect(y).toBeLessThanOrEqual(result.bbox.max[1] + 0.01);
    expect(z).toBeGreaterThanOrEqual(result.bbox.min[2] - 0.01);
    expect(z).toBeLessThanOrEqual(result.bbox.max[2] + 0.01);
  });
});

describe("fill interior", () => {
  function materialAt(solid: Manifold, x: number, y: number, z: number, size = 0.4): number {
    const probe = api.Manifold.cube([size, size, 0.35], true).translate([x, y, z]);
    const hit = solid.intersect(probe);
    const volume = hit.volume();
    probe.delete();
    hit.delete();
    return volume;
  }

  it("closes the wall-to-socket void and leaves the switch pocket and stem hole", () => {
    const open = defaultParams();
    const filled = { ...open, fillInterior: true };
    const gap = { x: 0, y: 4, z: open.socketHeight + 1.4 };
    const pocket = { x: 0, y: 4, z: open.socketHeight * 0.45 };
    const hole = { x: 0, y: 0, z: open.socketHeight + 1.4 };
    const clearance = effectiveStemClearance(open);
    const outerR = (open.stemOuterDiameter + clearance) / 2;
    const postR = filledPostRadius(outerR, open.stemCrossLength + clearance);
    const zSocket = open.socketHeight + 1.4;
    // Post wall, outside the cross arms.
    const post = { x: 1.15, y: 1.15, z: zSocket };
    // Annular gap between the post and the outer cylinder bore.
    const annulus = { x: (postR + outerR) / 2, y: 0, z: zSocket };
    let openGap = 1;
    let filledGap = 0;
    let filledPocket = 1;
    let filledHole = 1;
    let filledPost = 0;
    let filledAnnulus = 1;
    build(open, null, (solid) => {
      openGap = materialAt(solid, gap.x, gap.y, gap.z);
    });
    const result = watertight(filled);
    build(filled, null, (solid) => {
      filledGap = materialAt(solid, gap.x, gap.y, gap.z);
      filledPocket = materialAt(solid, pocket.x, pocket.y, pocket.z);
      filledHole = materialAt(solid, hole.x, hole.y, hole.z);
      filledPost = materialAt(solid, post.x, post.y, post.z);
      filledAnnulus = materialAt(solid, annulus.x, annulus.y, annulus.z, 0.22);
    });
    expect(openGap).toBeLessThan(0.002);
    expect(filledGap).toBeGreaterThan(0.04);
    expect(filledPocket).toBeLessThan(0.002);
    expect(filledHole).toBeLessThan(0.002);
    expect(filledPost).toBeGreaterThan(0.04);
    expect(filledAnnulus).toBeLessThan(0.002);
    expect(result.volume).toBeGreaterThan(build(open).volume + 80);

    const wide = { ...applyUnit(open, 2), fillInterior: true };
    const spacing = 23.8;
    build(wide, null, (solid) => {
      expect(materialAt(solid, spacing / 4, 0, open.socketHeight + 1.4)).toBeGreaterThan(0.04);
      expect(materialAt(solid, spacing / 2, 0, open.socketHeight + 1.4)).toBeLessThan(0.002);
      expect(materialAt(solid, spacing / 4, 0, open.socketHeight * 0.45)).toBeLessThan(0.002);
    });

    const choc = { ...applyStem(open, "choc"), fillInterior: true };
    watertight(choc);
    build(choc, null, (solid) => {
      expect(materialAt(solid, 0, 3.2, choc.socketHeight + 1.2)).toBeGreaterThan(0.04);
      expect(materialAt(solid, 0, 0, choc.socketHeight + 1.2)).toBeLessThan(0.002);
      expect(materialAt(solid, 0, 3.2, choc.socketHeight * 0.4)).toBeLessThan(0.002);
    });

    const alps = { ...applyStem(open, "alps"), fillInterior: true };
    watertight(alps);
    build(alps, null, (solid) => {
      expect(materialAt(solid, 0, 3.2, alps.socketHeight + 1.4)).toBeGreaterThan(0.04);
      expect(materialAt(solid, 0, 0, alps.socketHeight + 1.4)).toBeLessThan(0.002);
    });

    watertight({ ...open, shellStyle: "flanged", fillInterior: true });
  });
});

describe("switch socket", () => {
  function socketOpening(params: KeycapParams): number {
    const expected = params.stemCrossLength + effectiveStemClearance(params);
    let found = -1;
    build(params, null, (solid) => {
      for (let z = 0.2; z <= 12; z += 0.2) {
        const gap = gapAroundZero(solid, [-8, 0, z], [8, 0, z], 0);
        if (gap && Math.abs(gap - expected) < 0.4) {
          found = z;
          break;
        }
      }
    });
    return found;
  }

  it("stays put when the shell grows", () => {
    const mx = defaultParams();
    const choc = applyStem(mx, "choc");
    const mxSocket = socketOpening(mx);
    const chocSocket = socketOpening(choc);
    expect(mxSocket).toBeGreaterThan(2.5);
    expect(mxSocket).toBeLessThan(4.6);
    expect(chocSocket).toBeLessThan(mxSocket - 1);
    expect(Math.abs(socketOpening({ ...mx, height: mx.height + 4 }) - mxSocket)).toBeLessThan(0.35);
    expect(Math.abs(socketOpening({ ...choc, height: 12 }) - chocSocket)).toBeLessThan(0.35);
    const custom = { ...mx, mount: "custom" as const, socketHeight: 2.4, height: 15 };
    expect(Math.abs(socketOpening(custom) - socketOpening({ ...custom, height: 8 }))).toBeLessThan(0.35);
    const tall = watertight({ ...mx, height: mx.height + 4 });
    expect(tall.bbox.max[2] - tall.bbox.min[2]).toBeGreaterThan(mx.height + 3);
  });
});

describe("wall thinness", () => {
  it("thins toward 0.60mm, thickens toward 3.00mm, and survives a profile change", () => {
    const base = defaultParams();
    expect(effectiveWallThickness(base)).toBe(base.wallThickness);
    expect(effectiveWallThickness({ ...base, wallThinness: 50 })).toBe(0.9);
    expect(effectiveWallThickness({ ...base, wallThinness: 100 })).toBe(0.6);
    expect(effectiveWallThickness({ ...base, wallThinness: -50 })).toBe(2.1);
    expect(effectiveWallThickness({ ...base, wallThinness: -100 })).toBe(3);
    expect(applyProfile({ ...base, wallThinness: -40 }, "sa").wallThinness).toBe(-40);
  });

  it("removes shell material when thinned and adds it when thickened", () => {
    const base = defaultParams();
    const designed = build(base);
    const thin = build({ ...base, wallThinness: 100 });
    const thick = build({ ...base, wallThinness: -100 });
    expect(thin.volume).toBeLessThan(designed.volume - 5);
    expect(thick.volume).toBeGreaterThan(designed.volume + 5);
    expect(thin.components).toBe(1);
    expect(thick.components).toBe(1);
    expect(thin.warnings.some((warning) => warning.includes("0.8"))).toBe(true);
  });
});

describe("stem looseness", () => {
  it("adds play on top of the designed clearance and survives a stem change", () => {
    const base = defaultParams();
    expect(effectiveStemClearance(base)).toBe(base.stemClearance);
    expect(effectiveStemClearance({ ...base, stemLooseness: 100 })).toBe(base.stemClearance + 0.5);
    expect(effectiveStemClearance({ ...base, stemLooseness: 40 })).toBe(base.stemClearance + 0.2);
    expect(applyStem({ ...base, stemLooseness: 40 }, "choc").stemLooseness).toBe(40);
  });

  it("widens the cross hole and leaves the shell", () => {
    const snug = defaultParams();
    const loose = { ...snug, stemLooseness: 100 };
    const expected = snug.stemCrossLength + snug.stemClearance + 0.5;
    let slot = 0;
    build(loose, null, (solid) => {
      for (let z = 2; z <= 7.2; z += 0.2) {
        const gap = gapAroundZero(solid, [-6, 0, z], [6, 0, z], 0);
        if (gap && Math.abs(gap - expected) < Math.abs(slot - expected)) slot = gap;
      }
    });
    expect(Math.abs(slot - expected)).toBeLessThan(0.08);
    const snugBuild = build(snug);
    const looseBuild = build(loose);
    expect(looseBuild.volume).toBeLessThan(snugBuild.volume - 1);
    expect(looseBuild.bbox.max[0] - looseBuild.bbox.min[0]).toBeCloseTo(
      snugBuild.bbox.max[0] - snugBuild.bbox.min[0],
      2,
    );
  });
});

describe("share format", () => {
  it("round-trips query strings and JSON", () => {
    const params = applyUnit(
      { ...applyProfile(defaultParams(), "sa"), legend: "あ", homing: "dot", legendX: -1.5, stemLooseness: 35 },
      2.25,
    );
    const fromQuery = paramsFromQuery(paramsToQuery(params));
    const fromJson = paramsFromJson(paramsToJson(params));
    expect(fromQuery).toEqual(params);
    expect(fromJson).toEqual(params);
    const filled = paramsFromQuery(paramsToQuery({ ...params, fillInterior: true }));
    expect(filled?.fillInterior).toBe(true);
    expect(paramsFromJson(paramsToJson({ ...params, fillInterior: true })).fillInterior).toBe(true);
    expect(paramsFromQuery("")).toBeNull();
  });
});
