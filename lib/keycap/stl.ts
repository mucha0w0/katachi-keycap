export interface IndexedMesh {
  vertProperties: Float32Array;
  triVerts: Uint32Array;
  numProp: number;
}

export function meshToBinaryStl(mesh: IndexedMesh): ArrayBuffer {
  const { vertProperties, triVerts, numProp } = mesh;
  const triCount = triVerts.length / 3;
  const buffer = new ArrayBuffer(84 + triCount * 50);
  const view = new DataView(buffer);
  const header = new TextEncoder().encode("katachi keycap — manifold solid");
  new Uint8Array(buffer, 0, 80).set(header.subarray(0, Math.min(80, header.length)));
  view.setUint32(80, triCount, true);
  let offset = 84;
  const at = (index: number) => {
    const base = index * numProp;
    return [vertProperties[base], vertProperties[base + 1], vertProperties[base + 2]] as const;
  };
  for (let tri = 0; tri < triCount; tri++) {
    const a = at(triVerts[tri * 3]);
    const b = at(triVerts[tri * 3 + 1]);
    const c = at(triVerts[tri * 3 + 2]);
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    view.setFloat32(offset, nx, true);
    offset += 4;
    view.setFloat32(offset, ny, true);
    offset += 4;
    view.setFloat32(offset, nz, true);
    offset += 4;
    for (const v of [a, b, c]) {
      view.setFloat32(offset, v[0], true);
      offset += 4;
      view.setFloat32(offset, v[1], true);
      offset += 4;
      view.setFloat32(offset, v[2], true);
      offset += 4;
    }
    view.setUint16(offset, 0, true);
    offset += 2;
  }
  return buffer;
}

export function readBinaryStl(buffer: ArrayBuffer): {
  positions: Float32Array;
  indices: Uint32Array;
} {
  const view = new DataView(buffer);
  const triCount = view.getUint32(80, true);
  const map = new Map<string, number>();
  const positions: number[] = [];
  const indices: number[] = [];
  let offset = 84;
  const weld = (x: number, y: number, z: number) => {
    const key = `${x},${y},${z}`;
    let index = map.get(key);
    if (index === undefined) {
      index = positions.length / 3;
      map.set(key, index);
      positions.push(x, y, z);
    }
    indices.push(index);
  };
  for (let tri = 0; tri < triCount; tri++) {
    offset += 12;
    for (let vertex = 0; vertex < 3; vertex++) {
      const x = view.getFloat32(offset, true);
      offset += 4;
      const y = view.getFloat32(offset, true);
      offset += 4;
      const z = view.getFloat32(offset, true);
      offset += 4;
      weld(x, y, z);
    }
    offset += 2;
  }
  return {
    positions: Float32Array.from(positions),
    indices: Uint32Array.from(indices),
  };
}
