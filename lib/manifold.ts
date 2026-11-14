import Module from "manifold-3d";
import type { ManifoldToplevel } from "manifold-3d";

let pending: Promise<ManifoldToplevel> | null = null;

export function getManifold(): Promise<ManifoldToplevel> {
  if (!pending) {
    pending = (async () => {
      const wasm =
        typeof window === "undefined"
          ? await Module()
          : await Module({ locateFile: () => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/manifold.wasm` });
      wasm.setup();
      wasm.setCircularSegments(256);
      wasm.setMinCircularEdgeLength(0.01);
      wasm.setMinCircularAngle(1);
      return wasm;
    })();
  }
  return pending;
}

export type { ManifoldToplevel };
