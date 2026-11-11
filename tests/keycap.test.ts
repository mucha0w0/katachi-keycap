import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { Manifold, ManifoldToplevel, Vec3 } from "manifold-3d";
import { buildKeycap } from "../lib/keycap/geometry";
import { KEYCAP_TEMPLATES, matchingTemplate, paramsMatch } from "../lib/keycap/templates";
import {
  applyProfile,
  applyStem,
  applyUnit,
  defaultParams,
  paramsFromJson,
  paramsFromQuery,
  paramsToJson,
  paramsToQuery,
  type KeycapParams,
} from "../lib/keycap/params";
import { meshToBinaryStl, readBinaryStl } from "../lib/keycap/stl";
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
      const expectedLength = params.stemCrossLength + params.stemClearance;
      const expectedWidth = params.stemCrossWidth + params.stemClearance;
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

function maxEdgeAspect(params: KeycapParams): number {
  const { mesh } = build(params);
  const { vertProperties: positions, triVerts: indices } = mesh;
  let maxAspect = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const at = (i: number) => {
      const v = indices[t + i] * 3;
      return [positions[v], positions[v + 1], positions[v + 2]] as const;
    };
    const [a, b, c] = [at(0), at(1), at(2)];
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const bc = Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]);
    const ca = Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
    const longest = Math.max(ab, bc, ca);
    const shortest = Math.min(ab, bc, ca);
    const aspect = shortest > 1e-8 ? longest / shortest : 999;
    if (aspect > maxAspect) maxAspect = aspect;
  }
  return maxAspect;
}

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
    expect(maxEdgeAspect(flanged)).toBeLessThan(250);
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

describe("share format", () => {
  it("round-trips query strings and JSON", () => {
    const params = applyUnit(
      { ...applyProfile(defaultParams(), "sa"), legend: "あ", homing: "dot", legendX: -1.5 },
      2.25,
    );
    const fromQuery = paramsFromQuery(paramsToQuery(params));
    const fromJson = paramsFromJson(paramsToJson(params));
    expect(fromQuery).toEqual(params);
    expect(fromJson).toEqual(params);
    expect(paramsFromQuery("")).toBeNull();
  });
});
