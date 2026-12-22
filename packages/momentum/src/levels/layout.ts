import { Random } from '../random';
import { CHUNKS, type Chunk, type ChunkRole, type Side } from './chunks';
import { pick, shuffle } from './pick';

/** The plan of a vault on a coarse grid of cells: which room goes where and what leads where. */

export interface PlacedRoom {
  readonly chunk: Chunk;
  readonly column: number;
  readonly row: number;
  readonly mirrored: boolean;
  /** Position along the way in, or -1 for a side room. */
  readonly order: number;
}

export interface Opening {
  /** The left or upper cell of the pair. */
  readonly column: number;
  readonly row: number;
  readonly vertical: boolean;
  readonly kind: 'open' | 'brittle';
}

export interface Layout {
  readonly columns: number;
  readonly rows: number;
  readonly rooms: readonly PlacedRoom[];
  readonly openings: readonly Opening[];
}

export interface LayoutSize {
  readonly columns: number;
  readonly rows: number;
  /** Cells walked from the door to the core room. */
  readonly steps: readonly [least: number, most: number];
  readonly treasures: number;
}

type Cell = number;

const chunksFor = (role: ChunkRole, depth: number): Chunk[] =>
  CHUNKS.filter(chunk => chunk.role === role && depth >= chunk.depths[0] && depth <= chunk.depths[1]);

/** Cores drawn for one depth only are that depth's set piece. The rest come in an order that never repeats in a run. */
function pickCore(seed: number, depth: number): Chunk {
  const cores = chunksFor('core', depth);
  return cores.find(core => core.depths[0] === core.depths[1]) ?? shuffle(new Random(seed ^ 0x70c4e5d), cores)[depth % cores.length];
}

export function planLayout(random: Random, seed: number, depth: number, size: LayoutSize): Layout | undefined {
  const { columns, rows } = size;
  const cellAt = (column: number, row: number): Cell => row * columns + column;
  const columnOf = (cell: Cell): number => cell % columns;
  const rowOf = (cell: Cell): number => Math.floor(cell / columns);
  const neighbours = (cell: Cell): Cell[] => {
    const found: Cell[] = [];
    if (columnOf(cell) > 0) found.push(cell - 1);
    if (columnOf(cell) < columns - 1) found.push(cell + 1);
    if (rowOf(cell) > 0) found.push(cell - columns);
    if (rowOf(cell) < rows - 1) found.push(cell + columns);
    return found;
  };
  const sideTowards = (from: Cell, to: Cell): Side =>
    to === from + 1 ? 'right' : to === from - 1 ? 'left' : to > from ? 'down' : 'up';

  const core = pickCore(seed, depth);
  const coreColumn = 1 + Math.floor(random.next() * (columns - core.width));
  const coreRow = Math.floor(random.next() * (rows - core.height + 1));
  const coreCells = new Set<Cell>();
  for (let row = 0; row < core.height; row++) {
    for (let column = 0; column < core.width; column++) coreCells.add(cellAt(coreColumn + column, coreRow + row));
  }

  // The way in: a random walk that never crosses itself, from the left edge to the core room.
  const length = size.steps[0] + Math.floor(random.next() * (size.steps[1] - size.steps[0] + 1));
  const door = cellAt(0, Math.floor(random.next() * rows));
  if (coreCells.has(door)) return undefined;
  const walk = [door];
  while (walk.length < length) {
    const options = neighbours(walk[walk.length - 1]).filter(cell => !coreCells.has(cell) && !walk.includes(cell));
    if (options.length === 0) return undefined;
    walk.push(pick(random, options));
  }
  const last = walk[walk.length - 1];
  const entrance = pick(random, neighbours(last).filter(cell => coreCells.has(cell)));
  if (entrance === undefined || core.closed.includes(sideTowards(entrance, last))) return undefined;

  // Group steps of the walk into rooms, big ones first by preference.
  const owner = new Map<Cell, number>();
  const rooms: PlacedRoom[] = [];
  const used = new Set<Chunk>();
  const sidesNeeded = (cells: readonly Cell[]): Side[] => cells.flatMap(cell => {
    const at = walk.indexOf(cell);
    if (at < 0) return [];
    const next = [walk[at - 1], walk[at + 1] ?? entrance].filter(other => other !== undefined && !cells.includes(other));
    return next.map(other => sideTowards(cell, other));
  });
  const place = (role: ChunkRole, cells: readonly Cell[], order: number): boolean => {
    const needed = sidesNeeded(cells);
    const fitting = chunksFor(role, depth).filter(chunk => !needed.some(side => chunk.closed.includes(side)));
    const fresh = fitting.filter(chunk => !used.has(chunk));
    const chunk = role === 'core' ? core : pick(random, fresh.length > 0 ? fresh : fitting);
    if (chunk === undefined) return false;
    used.add(chunk);
    for (const cell of cells) owner.set(cell, rooms.length);
    rooms.push({
      chunk, order,
      column: Math.min(...cells.map(columnOf)), row: Math.min(...cells.map(rowOf)),
      mirrored: role !== 'door' && random.next() < 0.5,
    });
    return true;
  };

  if (!place('door', [door], 0)) return undefined;
  for (let step = 1; step < walk.length;) {
    const [a, b, c] = [walk[step], walk[step + 1], walk[step + 2]];
    const order = rooms.length;
    if (c !== undefined && b - a !== c - b && random.next() < 0.6) {
      // A turn can grow into an arena if the fourth cell of its square is spare.
      const spare = a + c - b;
      if (!coreCells.has(spare) && !walk.includes(spare) && !owner.has(spare) && place('arena', [a, b, c, spare], order)) {
        step += 3;
        continue;
      }
    }
    const isStraight = c !== undefined && b - a === c - b;
    if (isStraight && random.next() < 0.7 && place(Math.abs(a - b) === 1 ? 'long-hall' : 'long-shaft', [a, b, c], order)) {
      step += 3;
      continue;
    }
    if (b !== undefined && random.next() < 0.85 && place(Math.abs(a - b) === 1 ? 'hall' : 'shaft', [a, b], order)) {
      step += 2;
      continue;
    }
    if (!place('room', [a], order)) return undefined;
    step++;
  }
  place('core', [...coreCells], rooms.length);

  const openings: Opening[] = [];
  const connect = (from: Cell, to: Cell, kind: Opening['kind']): void => {
    const first = Math.min(from, to);
    openings.push({ column: columnOf(first), row: rowOf(first), vertical: Math.abs(from - to) !== 1, kind });
  };
  [...walk, entrance].forEach((cell, index, all) => {
    if (index > 0 && owner.get(cell) !== owner.get(all[index - 1])) connect(all[index - 1], cell, 'open');
  });

  // Side rooms: prizes behind brittle walls, and loops that leave one room and break into another.
  const accepts = (cell: Cell, to: Cell): boolean => {
    const room = owner.get(cell);
    return room !== undefined && !rooms[room].chunk.closed.includes(sideTowards(cell, to));
  };
  const spares = shuffle(random, [...Array(columns * rows).keys()].filter(cell => !owner.has(cell)));
  let treasures = 0;
  for (const cell of spares) {
    const doors = shuffle(random, neighbours(cell).filter(other => accepts(other, cell) && owner.get(other) !== 0));
    if (doors.length === 0) continue;
    if (treasures < size.treasures) {
      if (!place('treasure', [cell], -1)) continue;
      treasures++;
      connect(cell, doors[0], 'brittle');
      if (doors.length > 1 && owner.get(doors[1]) !== owner.get(doors[0])) connect(cell, doors[1], 'brittle');
    } else if (doors.length > 1 && owner.get(doors[1]) !== owner.get(doors[0]) && place('room', [cell], -1)) {
      connect(cell, doors[0], 'open');
      if (accepts(cell, doors[1])) connect(cell, doors[1], 'brittle');
    }
  }

  // Shortcuts: rooms that touch but are far apart on the way in.
  const candidates: { from: Cell; to: Cell; gain: number }[] = [];
  for (const [cell, room] of owner) {
    for (const other of [cell + 1, cell + columns]) {
      const otherRoom = owner.get(other);
      if (otherRoom === undefined || otherRoom === room || !neighbours(cell).includes(other)) continue;
      const gain = Math.abs(rooms[room].order - rooms[otherRoom].order);
      if (rooms[room].order < 0 || rooms[otherRoom].order < 0 || gain < 2) continue;
      if (accepts(cell, other) && accepts(other, cell)) candidates.push({ from: cell, to: other, gain });
    }
  }
  const linked = new Set<string>();
  for (const { from, to } of shuffle(random, candidates).sort((a, b) => b.gain - a.gain)) {
    const pair = [owner.get(from), owner.get(to)].join();
    if (linked.size >= 5 || linked.has(pair)) continue;
    linked.add(pair);
    connect(from, to, 'brittle');
  }
  // Steel nobody ever sees makes a level feel smaller than it is.
  const cells = [...owner.keys()];
  const spans = cells.some(cell => columnOf(cell) === columns - 1) && cells.some(cell => rowOf(cell) === 0)
    && cells.some(cell => rowOf(cell) === rows - 1);
  return linked.size > 0 && spans ? { columns, rows, rooms, openings } : undefined;
}
