export interface KeySpot {
  x: number;
  y: number;
}

export interface KeyLayout {
  spots: KeySpot[];
  spanX: number;
  spanY: number;
}

const GAP_X = 6;
const GAP_Y = 8;
const ROW_LIMIT = 150;

export function layoutKeys(count: number, width: number, depth: number): KeyLayout {
  const keyW = Math.max(width, 1);
  const keyD = Math.max(depth, 1);
  const limit = Math.max(keyW, ROW_LIMIT);
  const rows: number[][] = [[]];
  let used = 0;
  for (let index = 0; index < count; index++) {
    if (used > 0 && used + keyW > limit) {
      rows.push([]);
      used = 0;
    }
    rows[rows.length - 1].push(index);
    used += keyW + GAP_X;
  }
  const spanY = rows.length * keyD + Math.max(0, rows.length - 1) * GAP_Y;
  const spots: KeySpot[] = new Array(count);
  let spanX = 0;
  rows.forEach((indexes, row) => {
    const rowW = indexes.length * keyW + Math.max(0, indexes.length - 1) * GAP_X;
    spanX = Math.max(spanX, rowW);
    const z = -spanY / 2 + keyD / 2 + row * (keyD + GAP_Y);
    indexes.forEach((index, column) => {
      spots[index] = {
        x: -rowW / 2 + keyW / 2 + column * (keyW + GAP_X),
        y: z,
      };
    });
  });
  return { spots, spanX, spanY };
}
