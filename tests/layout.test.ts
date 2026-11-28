import { describe, expect, it } from "vitest";
import { layoutKeys } from "../lib/keycap/layout";

describe("key layout", () => {
  it("centers a single key", () => {
    const layout = layoutKeys(1, 18, 18);
    expect(layout.spots[0]).toEqual({ x: 0, y: 0 });
  });

  it("places equal keys in a row with a gap", () => {
    const layout = layoutKeys(3, 18, 18);
    expect(layout.spots.map((spot) => spot.y)).toEqual([0, 0, 0]);
    expect(layout.spots[1].x).toBe(0);
    expect(layout.spots[1].x - layout.spots[0].x).toBe(24);
    expect(layout.spanX).toBe(18 * 3 + 6 * 2);
  });

  it("wraps keys that would overflow a wide row", () => {
    const wide = 18 + 6 * 19.05;
    const layout = layoutKeys(2, wide, 18);
    expect(layout.spots[0].x).toBe(0);
    expect(layout.spots[1].x).toBe(0);
    expect(layout.spots[1].y).not.toBe(layout.spots[0].y);
    expect(Math.abs(layout.spots[1].y - layout.spots[0].y)).toBe(26);
  });
});
