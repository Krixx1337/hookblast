import { Container, Graphics } from 'pixi.js';
import { TILE } from '../sim/tuning';
import { WIDTH, type Block } from '../sim/types';
import type { Vinyl } from './arenas/look';
import type { History } from './history';
import { Spring } from './spring';
import { clamp01, gradient, mix, WHITE } from './style';
import { teardown } from './teardown';

/** Floats hang this far below what you collide with, so a thin floor still looks fat with air. */
const BELLY = 10;
const ROUND = 13;
/** How far a float reaches under whatever solid thing it is tied to. */
const TUCK = 9;
/** Every so many cells one is pale, like the bands on a swim ring. */
const BAND = 5;
/** Moving floors come back round this far past the arena. */
const WRAP = 80;
const FADE = 48;

/** One breakable cell, and what it touches while everything is whole. */
interface Cell {
  block: Block;
  left?: Block;
  right?: Block;
  above?: Block;
  below?: Block;
  pale: boolean;
  /** Flags below: what the drawing was made from. Broken is 0. */
  state: number;
}

/** Cells side by side at the same height. Whole stretches of them are drawn as one float. */
interface Row { cells: Cell[]; floats: Float[] }
interface Float { root: Container; skin: Graphics; rim: Graphics; first: Block; last: Block; bounce: Spring }

const WHOLE = 1;
/** Joined to the cell before it. */
const JOINED = 2;
/** Nothing on top. */
const BARE = 4;
/** Nothing below. */
const HANGING = 8;

const near = (a: number, b: number) => Math.abs(a - b) < 1;
const beside = (a: Block, b: Block) => near(a.x + a.width, b.x) && near(a.y, b.y) && near(a.height, b.height);
const onTop = (a: Block, b: Block) => near(a.y + a.height, b.y) && Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > b.width / 2;

/** Groups breakable cells into rows, left to right. */
export function rowsOf(blocks: readonly Block[]): Omit<Cell, 'state' | 'pale'>[][] {
  const floor = blocks.filter(({ kind }) => kind === 'brittle' || kind === 'solid' || kind === 'raft');
  const cells = floor.filter(({ kind }) => kind === 'brittle').map(block => ({
    block,
    left: floor.find(other => beside(other, block)), right: floor.find(other => beside(block, other)),
    above: floor.find(other => onTop(other, block)), below: floor.find(other => onTop(block, other)),
  }));
  const byBlock = new Map(cells.map(cell => [cell.block, cell]));
  return cells.filter(({ left }) => left?.kind !== 'brittle').map(first => {
    const row = [first];
    for (let next = first.right && byBlock.get(first.right); next; next = next.right && byBlock.get(next.right)) row.push(next);
    return row;
  });
}

/** Works out every cell's flags again. Says whether any broke, came back or drifted off from its neighbours. */
export function refresh(cells: readonly Omit<Cell, 'pale'>[]): boolean {
  let any = false;
  for (const cell of cells) {
    const { block, left, above, below } = cell;
    let state = 0;
    if (!block.broken) {
      state = WHOLE;
      if (left?.kind === 'brittle' && !left.broken && beside(left, block)) state |= JOINED;
      if (!above || above.broken || !onTop(above, block)) state |= BARE;
      if (!below || below.broken || !onTop(block, below)) state |= HANGING;
    }
    if (state === cell.state) continue;
    cell.state = state;
    any = true;
  }
  return any;
}

/** Splits a row into its whole stretches, as indices from and to. */
export function pieces(cells: readonly { state: number }[]): [number, number][] {
  const found: [number, number][] = [];
  cells.forEach(({ state }, i) => {
    if (!state) return;
    if (state & JOINED && i) found[found.length - 1][1] = i + 1;
    else found.push([i, i + 1]);
  });
  return found;
}

/** All the breakable floor: fat striped floats that tear where a cell is gone. Redrawn only where something changed. */
export class Floors {
  readonly view = new Container();
  /** Dark edges of every float lie under all of them, so stacked rows look like one thing. */
  private readonly rims = this.view.addChild(new Container());
  private readonly skins = this.view.addChild(new Container());
  private readonly rows: Row[];
  private readonly spot = { x: 0, y: 0 };

  constructor(blocks: readonly Block[], private readonly look: readonly [Vinyl, Vinyl]) {
    this.rows = rowsOf(blocks).map(cells => ({
      cells: cells.map((cell, i) => ({ ...cell, pale: i % BAND === (cells.length < 4 ? 1 : 2), state: -1 })), floats: [] as Float[],
    })).sort((a, b) => b.cells[0].block.y - a.cells[0].block.y);
    // Lower rows come first, so each float hangs over the one below it.
    for (let i = 0; i < this.rows.length; i++) {
      this.rims.addChild(new Container());
      this.skins.addChild(new Container());
    }
  }

  update(history: History, alpha: number, dt: number): void {
    this.rows.forEach((row, index) => {
      if (refresh(row.cells)) this.redraw(row, index);
      for (const float of row.floats) this.place(float, row.cells.length, history, alpha, dt);
    });
  }

  private place({ root, skin, rim, first, last, bounce }: Float, cells: number, history: History, alpha: number, dt: number): void {
    const { spot } = this;
    if (first.velocity) {
      history.at('b' + first.id, first, alpha, spot);
      root.position.set(spot.x, spot.y);
      rim.position.set(spot.x, spot.y);
      root.alpha = rim.alpha = edgeFade(spot.x, last.x + last.width - first.x, cells * first.width, first.velocity.x);
    }
    // The top stays put, as people stand on it. Only the belly swings.
    skin.scale.y = rim.scale.y = 1 + bounce.advance(dt) * 0.5;
  }

  private redraw(row: Row, index: number): void {
    const again = row.floats.length > 0;
    for (const { root, rim } of row.floats) {
      teardown(root);
      teardown(rim);
    }
    row.floats = pieces(row.cells).map(([from, to]) => {
      const cells = row.cells.slice(from, to);
      const [first, last] = [cells[0].block, cells[cells.length - 1].block];
      const root = (this.skins.children[index] as Container).addChild(new Container());
      const rim = (this.rims.children[index] as Container).addChild(new Graphics());
      const skin = root.addChild(new Graphics());
      root.position.set(first.x, first.y);
      rim.position.set(first.x, first.y);
      draw(skin, rim, cells, this.look);
      const bounce = new Spring(420, 11);
      if (again) bounce.kick(7);
      return { root, skin, rim, first, last, bounce };
    });
  }
}

/**
 * Moving floors slip away as they leave instead of blinking out, for windows that show the sea past the edge.
 * `row` is how wide the whole thing was: its front goes first, so by then all of it has to be gone.
 */
export function edgeFade(x: number, width: number, row: number, speed = 0): number {
  if (!speed) return 1;
  /** How much of it is still in the arena. */
  const left = speed > 0 ? WIDTH - x : x + width;
  return clamp01((left - (row - WRAP - TILE)) / FADE);
}

/** Calls back with the stretches of neighbouring cells that have a flag. */
function stretches(cells: readonly Cell[], flag: number, draw: (from: number, to: number) => void): void {
  for (let i = 0; i < cells.length; i++) {
    if (!(cells[i].state & flag)) continue;
    const from = i;
    while (i + 1 < cells.length && cells[i + 1].state & flag) i++;
    draw(from, i + 1);
  }
}

type Corners = [topLeft: number, topRight: number, bottomRight: number, bottomLeft: number];

function rounded(g: Graphics, x: number, y: number, w: number, h: number, [a, b, c, d]: Corners): Graphics {
  return g.moveTo(x + a, y).lineTo(x + w - b, y).quadraticCurveTo(x + w, y, x + w, y + b).lineTo(x + w, y + h - c)
    .quadraticCurveTo(x + w, y + h, x + w - c, y + h).lineTo(x + d, y + h).quadraticCurveTo(x, y + h, x, y + h - d)
    .lineTo(x, y + a).quadraticCurveTo(x, y, x + a, y).closePath();
}

function draw(g: Graphics, rim: Graphics, cells: readonly Cell[], [pale, main]: readonly [Vinyl, Vinyl]): void {
  const { height: h, width: w } = cells[0].block;
  const [first, last] = [cells[0], cells[cells.length - 1]];
  const at = (i: number) => i * w;
  // Tied to something that never breaks: no round end there, it slips underneath.
  const [tuckLeft, tuckRight] = [first.left, last.right].map(block => !!block && block.kind !== 'brittle');
  const from = tuckLeft ? -TUCK : 0;
  const to = at(cells.length) + (tuckRight ? TUCK : 0);
  const r = Math.min(ROUND, (to - from) * 0.45);
  const corners: Corners = [tuckLeft ? 0 : r, tuckRight ? 0 : r, tuckRight ? 0 : r, tuckLeft ? 0 : r];

  // The fat underside, wherever nothing is below.
  stretches(cells, HANGING, (a, b) => {
    const [x, end] = [a ? at(a) + 2 : from, b < cells.length ? at(b) - 2 : to];
    rounded(g, x, h * 0.4, end - x, h * 0.6 + BELLY, [0, 0, r, r]).fill(gradient(main.main, main.main, main.dark, mix(main.dark, main.edge, 0.35)));
    rounded(rim, x, h * 0.4, end - x, h * 0.6 + BELLY, [0, 0, r, r]).stroke({ color: main.edge, width: 7, join: 'round' });
  });
  rounded(rim, from, 0, to - from, h, corners).fill(main.edge).stroke({ color: main.edge, width: 7, join: 'round' });
  rounded(g, from, 0, to - from, h + 1, corners).fill(gradient(main.light, main.main, main.main, mix(main.main, main.dark, 0.7)));

  cells.forEach((cell, i) => {
    if (!cell.pale) return;
    // A band all the way round the float.
    const low = cell.state & HANGING ? h + BELLY - 1 : h + 1;
    const [x, end] = [i ? at(i) - 1 : from + 3, i < cells.length - 1 ? at(i + 1) + 1 : to - 3];
    const [a, b] = [i || tuckLeft ? 0 : r - 3, i < cells.length - 1 || tuckRight ? 0 : r - 3];
    rounded(g, x, 1, end - x, low - 1, [a, b, b, a]).fill(gradient(pale.light, pale.main, pale.main, pale.dark));
  });

  // Welds between cells, pinched at the top where the skin shows.
  for (let i = 1; i < cells.length; i++) {
    const both = cells[i].state & cells[i - 1].state;
    const x = at(i);
    g.moveTo(x, both & BARE ? 4 : 1).quadraticCurveTo(x + 4, h / 2, x, both & HANGING ? h + BELLY - 3 : h);
    if (both & BARE) g.moveTo(x - 6, 0.5).quadraticCurveTo(x, 2, x, 7).quadraticCurveTo(x, 2, x + 6, 0.5);
  }
  if (cells.length > 1) g.stroke({ color: main.edge, width: 2, alpha: 0.42, cap: 'round' });

  // Light along the bottom of the belly and a long wet shine on top.
  stretches(cells, HANGING, (a, b) => {
    const [x, end] = [at(a) + r, at(b) - r];
    if (end - x > 6) g.roundRect(x, h + BELLY - 8, end - x, 3.5, 1.7).fill({ color: main.light, alpha: 0.55 });
  });
  stretches(cells, BARE, (a, b) => {
    for (let i = a; i < b;) {
      const next = Math.min(b, i + 4 - i % 4);
      const x = at(i) + (i ? 6 : r * 0.8);
      const end = at(next) - (next === cells.length ? r : 11);
      if (end - x > 8) g.roundRect(x, 4.5, end - x, 5, 2.5).fill({ color: WHITE, alpha: 0.85 });
      if (next < cells.length && end - x > 8) g.circle(end + 5, 7, 2.3).fill({ color: WHITE, alpha: 0.85 });
      i = next;
    }
  });

  if (first.left?.kind === 'brittle') tatter(g, rim, 0, h, -1, main);
  if (last.right?.kind === 'brittle') tatter(g, rim, to, h, 1, main);
}

/** Where a float was torn: puckered skin and a few loose shreds. */
function tatter(g: Graphics, rim: Graphics, x: number, h: number, side: number, look: Vinyl): void {
  for (const [t, long, drop] of [[0.2, 9, -5], [0.52, 12, 2], [0.8, 7, 7]]) {
    const y = h * t;
    const shape = [x - side * 3, y - 4.5, x + side * long, y + drop, x - side * 3, y + 4.5];
    rim.poly(shape).stroke({ color: look.edge, width: 6, join: 'round' });
    g.poly(shape).fill(look.dark);
  }
  for (const t of [0.24, 0.5, 0.76]) g.moveTo(x - side * 3, h * (0.5 + (t - 0.5) * 0.7)).lineTo(x - side * 12, h * t);
  g.stroke({ color: look.edge, width: 2.2, alpha: 0.6, cap: 'round' });
}
