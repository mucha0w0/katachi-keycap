import { describe, expect, it } from "vitest";
import { buildKeycap } from "../lib/keycap/geometry";
import { defaultParams } from "../lib/keycap/params";
import { addKey, decodeShare, duplicateKey, encodeShare, setFromParams, setText } from "../lib/keycap/set";
import { meshToBinaryStl, readBinaryStl } from "../lib/keycap/stl";
import { fontFromBuffer, type LegendFont } from "../lib/keycap/text";
import { getManifold } from "../lib/manifold";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { analyzeManifoldMesh } from "./mesh-check";

describe("keycap sets", () => {
  it("round-trips a multi-key share token", () => {
    let set = setFromParams({ ...defaultParams(), legend: "A", height: 12 });
    set = setText(set, "Esc");
    set = addKey(set);
    set = setText(set, "Tab");
    set = duplicateKey(set);
    const restored = decodeShare(encodeShare(set));
    expect(restored).toBeTruthy();
    expect(restored!.keys.map((key) => key.texts[0])).toEqual(["Esc", "Tab", "Tab"]);
    expect(restored!.params.height).toBe(12);
    expect(restored!.boxes).toHaveLength(1);
    expect(restored!.active).toBe(set.active);
  });

  it("keeps two legend boxes watertight", async () => {
    const api = await getManifold();
    const buf = readFileSync(join(process.cwd(), "public/fonts/Lato-Regular.ttf"));
    const copy = new ArrayBuffer(buf.byteLength);
    new Uint8Array(copy).set(buf);
    const font = fontFromBuffer(copy) as LegendFont;
    const result = buildKeycap(api, defaultParams(), null, undefined, [
      { text: "A", x: -2.2, y: 0.4, size: 3.2, angle: 0, style: "engrave", face: "top", font },
      { text: "B", x: 2.2, y: -0.8, size: 3.2, angle: 15, style: "emboss", face: "top", font },
    ]);
    const stl = readBinaryStl(meshToBinaryStl(result.mesh));
    expect(analyzeManifoldMesh(stl.positions, stl.indices).watertight).toBe(true);
    expect(result.components).toBe(1);
    expect(Math.abs(result.volume - buildKeycap(api, defaultParams(), null).volume)).toBeGreaterThan(0.05);
  });
});
