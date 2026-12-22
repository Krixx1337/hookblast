import { TILE, TILE_SIZE, type Vec2 } from '@hookblast/momentum';
import { CHUNK, type Grid } from './tileGrid';

/** Everything the picture needs to know about how far the collapse is from each tile. */
export class CollapseFront {
  /** Solid tiles in the order the collapse reaches them. */
  private readonly order: Uint32Array;
  /** The last moment each chunk is reached. */
  private readonly chunkEnd: Float32Array;

  constructor(private readonly grid: Grid, readonly distance: Readonly<Float32Array>) {
    const { columns, rows, tiles } = grid;
    this.order = Uint32Array.from(tiles.keys()).filter((index) => tiles[index] !== TILE.empty)
      .sort((a, b) => distance[a] - distance[b]);
    const across = Math.ceil(columns / CHUNK);
    this.chunkEnd = new Float32Array(across * Math.ceil(rows / CHUNK));
    distance.forEach((value, index) => {
      const chunk = Math.floor(Math.floor(index / columns) / CHUNK) * across + Math.floor((index % columns) / CHUNK);
      this.chunkEnd[chunk] = Math.max(this.chunkEnd[chunk], value);
    });
  }

  /** The void has covered every tile of this chunk, with room to spare for its ragged edge. */
  buried(chunk: number, front: number, margin: number): boolean {
    return this.chunkEnd[chunk] + margin < front;
  }

  /** Visits tiles still standing that go within `ahead` px, soonest first, until `visit` returns false. */
  eachDoomed(front: number, ahead: number, visit: (index: number, closeness: number) => boolean): void {
    let low = 0;
    let high = this.order.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.distance[this.order[middle]] < front) low = middle + 1;
      else high = middle;
    }
    for (let i = low; i < this.order.length; i += 1) {
      const index = this.order[i];
      const left = this.distance[index] - front;
      if (left > ahead) return;
      if (this.grid.tiles[index] === TILE.empty) continue;
      if (!visit(index, 1 - left / ahead)) return;
    }
  }

  /** Unit vector from a point back towards where the collapse comes from, or zero at the core. */
  sourceDirection(from: Readonly<Vec2>, output: Vec2): Vec2 {
    const { columns, rows } = this.grid;
    const startColumn = Math.max(0, Math.min(columns - 1, Math.floor(from.x / TILE_SIZE)));
    const startRow = Math.max(0, Math.min(rows - 1, Math.floor(from.y / TILE_SIZE)));
    let column = startColumn;
    let row = startRow;
    // Downhill a good way, so one odd corner doesn't swing the answer.
    for (let step = 0; step < 14; step += 1) {
      let best = this.distance[row * columns + column];
      let nextColumn = column;
      let nextRow = row;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const x = column + dx;
          const y = row + dy;
          if (x < 0 || y < 0 || x >= columns || y >= rows || this.distance[y * columns + x] >= best) continue;
          best = this.distance[y * columns + x];
          nextColumn = x;
          nextRow = y;
        }
      }
      if (nextColumn === column && nextRow === row) break;
      column = nextColumn;
      row = nextRow;
    }
    const x = column - startColumn;
    const y = row - startRow;
    const size = Math.hypot(x, y) || 1;
    output.x = x / size;
    output.y = y / size;
    return output;
  }
}
