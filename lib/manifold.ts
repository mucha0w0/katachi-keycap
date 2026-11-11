import Module from "manifold-3d";
import type { ManifoldToplevel } from "manifold-3d";

let pending: Promise<ManifoldToplevel> | null = null;

export function getManifold(): Promise<ManifoldToplevel> {
  if (!pending) {
    pending = (async () => {
      const wasm =
        typeof window === "undefined"
          ? await Module()
          : await Module({ locateFile: () => "/manifold.wasm" });
      wasm.setup();
      wasm.setCircularSegments(72);
      wasm.setMinCircularEdgeLength(0.18);
      wasm.setMinCircularAngle(6);
      return wasm;
    })();
  }
  return pending;
}

export type { ManifoldToplevel };
