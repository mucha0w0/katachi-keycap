export interface MeshReport {
  watertight: boolean;
  boundaryEdges: number;
  nonManifoldEdges: number;
  triangles: number;
  volume: number;
}

/** Every edge of a watertight solid is shared by exactly two triangles. */
export function analyzeManifoldMesh(
  positions: Float32Array,
  indices: Uint32Array,
): MeshReport {
  const edgeCount = new Map<string, number>();
  const triangles = indices.length / 3;
  let signed6 = 0;

  const key = (i: number, j: number) => (i < j ? `${i},${j}` : `${j},${i}`);

  for (let tri = 0; tri < triangles; tri++) {
    const ia = indices[tri * 3];
    const ib = indices[tri * 3 + 1];
    const ic = indices[tri * 3 + 2];
    const ax = positions[ia * 3];
    const ay = positions[ia * 3 + 1];
    const az = positions[ia * 3 + 2];
    const bx = positions[ib * 3];
    const by = positions[ib * 3 + 1];
    const bz = positions[ib * 3 + 2];
    const cx = positions[ic * 3];
    const cy = positions[ic * 3 + 1];
    const cz = positions[ic * 3 + 2];
    signed6 +=
      ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
    for (const [i, j] of [
      [ia, ib],
      [ib, ic],
      [ic, ia],
    ] as const) {
      const edge = key(i, j);
      edgeCount.set(edge, (edgeCount.get(edge) ?? 0) + 1);
    }
  }

  let boundaryEdges = 0;
  let nonManifoldEdges = 0;
  for (const count of edgeCount.values()) {
    if (count === 1) boundaryEdges++;
    else if (count !== 2) nonManifoldEdges++;
  }

  return {
    watertight: triangles > 0 && boundaryEdges === 0 && nonManifoldEdges === 0,
    boundaryEdges,
    nonManifoldEdges,
    triangles,
    volume: signed6 / 6,
  };
}
