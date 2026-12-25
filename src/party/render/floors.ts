import { Container, Graphics } from 'pixi.js';
import { DRIFT_FADE } from '../sim/tuning';
import type { Block } from '../sim/types';
import type { ArenaLook, BrittleSkin, Vinyl } from './arenas/look';
import { crust, snapped, thickCrust } from './crust';
import type { History } from './history';
import { lookAt, madeOf } from './materials';
import { Spring } from './spring';
import { clamp01, gradient, mix, WHITE } from './style';
import { teardown } from './teardown';

/** Every outer corner is this round, on whatever soft block. Half a tile at most, or thin floors would end in a point. */
export const ROUND = 14;
/** The dark line round everything. It lies inside the tiles, so they look as big as they are. */
export const RIM = 3.5;
/** Tough tiles are heavier: square shoulders where foam is round. */
const TOUGH_ROUND = 5;
/** How far a float reaches under whatever solid thing it is tied to. */
const TUCK = 9;
/** Every so many cells one is pale, like the bands on a swim ring. */
const BAND = 5;

/** About to fall. The same in every arena, so it only has to be learned once. */
export const HOT: Vinyl = { light: 0xffd36b, main: 0xff7a1a, dark: 0xdc3c10, edge: 0x6e1608 };

/** One breakable cell, and what it touches while everything is whole. */
export interface Cell {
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
interface Float {
  root: Container; skin: Graphics; rim: Graphics; first: Block; bounce: Spring;
  /** What it was drawn from. The same again keeps its drawing. */
  key: string;
  /** Seconds it has been shaking. */
  shaking?: number;
}

const WHOLE = 1;
/** Joined to the cell before it. */
const JOINED = 2;
/** Nothing on top. */
export const BARE = 4;
/** Nothing below. */
export const HANGING = 8;
const HEAVY = 16;
const CRACKED = 32;
/** About to fall: comes loose from its neighbours, so it can tremble without a redraw. */
export const SHAKING = 64;
/** Only cells of one kind join up. */
const KIND = HEAVY | SHAKING;

const near = (a: number, b: number) => Math.abs(a - b) < 1;
const beside = (a: Block, b: Block) => near(a.x + a.width, b.x) && near(a.y, b.y) && near(a.height, b.height);
const kindOf = ({ tough, crumbleAt }: Block) => (tough ? HEAVY : 0) | (crumbleAt !== undefined ? SHAKING : 0);
const onTop = (a: Block, b: Block) => near(a.y + a.height, b.y) && Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > b.width / 2;

/** Groups breakable cells into rows, left to right. */
export function rowsOf(blocks: readonly Block[]): Omit<Cell, 'state' | 'pale'>[][] {
  const floor = blocks.filter(({ kind }) => kind === 'brittle' || kind === 'solid' || kind === 'raft' || kind === 'belt' || kind === 'spring');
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

/** Works out every cell's flags again. Says whether any broke, came back, cracked, shook or drifted off from its neighbours. */
export function refresh(cells: readonly Omit<Cell, 'pale'>[]): boolean {
  let any = false;
  for (const cell of cells) {
    const { block, left, above, below } = cell;
    let state = 0;
    if (!block.broken) {
      state = WHOLE | kindOf(block) | (block.cracked ? CRACKED : 0);
      if (left?.kind === 'brittle' && !left.broken && beside(left, block) && !(state & SHAKING) && kindOf(left) === (state & KIND)) state |= JOINED;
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
  /** Dark edges of every float lie under all of them, so stacked rows are one thing. */
  private readonly rims = this.view.addChild(new Container());
  private readonly skins = this.view.addChild(new Container());
  private readonly rows: Row[];
  private readonly spot = { x: 0, y: 0 };

  /** `end` is how wide the map is. */
  constructor(blocks: readonly Block[], private readonly look: ArenaLook, private readonly end: number) {
    this.rows = rowsOf(blocks).map(cells => ({
      cells: cells.map((cell, i) => ({ ...cell, pale: i % BAND === (cells.length < 4 ? 1 : 2), state: -1 })), floats: [] as Float[],
    })).sort((a, b) => b.cells[0].block.y - a.cells[0].block.y);
    for (let i = 0; i < this.rows.length; i++) {
      this.rims.addChild(new Container());
      this.skins.addChild(new Container());
    }
  }

  update(history: History, alpha: number, dt: number): void {
    this.rows.forEach((row, index) => {
      if (refresh(row.cells)) this.redraw(row, index);
      for (const float of row.floats) this.place(float, history, alpha, dt);
    });
  }

  private place(float: Float, history: History, alpha: number, dt: number): void {
    const { root, skin, rim, first, bounce } = float;
    const { spot } = this;
    if (first.velocity) {
      history.at('b' + first.id, first, alpha, spot);
      root.position.set(spot.x, spot.y);
      rim.position.set(spot.x, spot.y);
      root.alpha = rim.alpha = driftFade(first, spot.x, this.end);
    }
    // The top stays put, as people stand on it. Only the underside swings.
    skin.scale.y = rim.scale.y = 1 + bounce.advance(dt) * 0.5;
    if (float.shaking !== undefined) this.tremble(float, float.shaking += dt);
  }

  /** Everything moves and changes colour through the finished drawing, so shaking costs no redraws. */
  private tremble({ root, skin, rim, first }: Float, time: number): void {
    // Each tile has its own beat, and gets wilder until it falls.
    const phase = first.id * 2.4;
    const wild = 1.6 + Math.min(1, time) * 1.6;
    const [x, y] = first.velocity ? [root.x, root.y] : [first.x, first.y];
    root.position.set(x + Math.sin(time * 61 + phase) * wild, y + Math.sin(time * 47 + phase * 1.7) * wild * 0.6);
    rim.position.copyFrom(root.position);
    root.rotation = rim.rotation = Math.sin(time * 38 + phase) * 0.022 * wild;
    skin.tint = mix(WHITE, 0xff8f7a, 0.5 + 0.5 * Math.sin(time * 16));
  }

  private redraw(row: Row, index: number): void {
    const again = row.floats.length > 0;
    const old = new Map(row.floats.map(float => [float.key, float]));
    row.floats = pieces(row.cells).map(([from, to]) => {
      const cells = row.cells.slice(from, to);
      const [first, last] = [cells[0].block, cells[cells.length - 1].block];
      const ends = [endOf(cells[0].left, first), endOf(cells[cells.length - 1].right, last)] as const;
      const key = [from, ...ends, ...cells.map(({ state }) => state)].join();
      const same = old.get(key);
      if (same) {
        old.delete(key);
        return same;
      }
      const root = (this.skins.children[index] as Container).addChild(new Container());
      const rim = (this.rims.children[index] as Container).addChild(new Graphics());
      const skin = root.addChild(new Graphics());
      root.position.set(first.x, first.y);
      rim.position.set(first.x, first.y);
      draw(skin, rim, cells, ends, this.look);
      const bounce = new Spring(420, 11);
      const shaking = cells[0].state & SHAKING ? 0 : undefined;
      if (again && shaking === undefined) bounce.kick(7);
      return { root, skin, rim, first, bounce, key, shaking };
    });
    for (const { root, rim } of old.values()) {
      teardown(root);
      teardown(rim);
    }
  }
}

/** How a float ends: in the open, tucked under something solid, against another kind of tile, or torn. */
type End = 'open' | 'tucked' | 'seam' | 'torn';

export function endOf(next: Block | undefined, block: Block): End {
  if (!next) return 'open';
  if (next.kind !== 'brittle') return 'tucked';
  return next.broken || !beside(next, block) && !beside(block, next) ? 'torn' : 'seam';
}

/**
 * Drifting floor is whole for as long as any of its raft is on the map, as people stand on it. It only fades past the edge,
 * and is gone by the time it jumps to the other side. `x` is where the block is drawn, `end` how wide the map is.
 */
export function driftFade({ drift }: Pick<Block, 'drift'>, x: number, end: number): number {
  if (!drift) return 1;
  const left = x - drift.at;
  const beyond = Math.max(left - end, -left - drift.length);
  return clamp01((drift.past - beyond) / DRIFT_FADE);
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

export type Corners = [topLeft: number, topRight: number, bottomRight: number, bottomLeft: number];

export function rounded(g: Graphics, x: number, y: number, w: number, h: number, [a, b, c, d]: Corners): Graphics {
  return g.moveTo(x + a, y).lineTo(x + w - b, y).quadraticCurveTo(x + w, y, x + w, y + b).lineTo(x + w, y + h - c)
    .quadraticCurveTo(x + w, y + h, x + w - c, y + h).lineTo(x + d, y + h).quadraticCurveTo(x, y + h, x, y + h - d)
    .lineTo(x, y + a).quadraticCurveTo(x, y, x + a, y).closePath();
}

/** One stretch of floor for a skin to draw on. Its shape, rim and main colour are there already. */
export interface Stretch {
  cells: readonly Cell[];
  /** Inside the rim, from the left edge of the first cell. Past the cells where it is tucked under something. */
  from: number;
  to: number;
  tucked: readonly [left: boolean, right: boolean];
  /** How round free corners are. */
  r: number;
  /** For bands now and then, and for everything else. Hot when it is about to fall. */
  pale: Vinyl;
  main: Vinyl;
}

/** How one skin is drawn. All of it stays inside the tiles, except for what hangs out of a tear. */
interface TileArt {
  /** How round free corners are where it takes one hit, for what is harder than foam. */
  round?: number;
  plain(g: Graphics, stretch: Stretch): void;
  /** Takes two hits: one raised slab per tile, on any map. */
  tough(g: Graphics, stretch: Stretch): void;
  /** The end at `x` beside a hole. `side` is where the hole is: -1 or 1. */
  torn(g: Graphics, rim: Graphics, x: number, h: number, side: number, look: Vinyl): void;
}

const FOAM: TileArt = { plain: foamSkin, tough: chunks, torn: tatter };
const SKINS: Record<BrittleSkin, TileArt> = {
  foam: FOAM,
  pastry: { plain: pastrySkin, tough: chunks, torn: tatter },
  crate: { round: 7, plain: crateSkin, tough: ironbound, torn: splintered },
  crystal: { round: 10, plain: crystalSkin, tough: thickIce, torn: shattered },
  crust: { round: 7, plain: crust, tough: thickCrust, torn: snapped },
  // Never gets here: `Bamboo` draws it.
  bamboo: FOAM,
};

function draw(g: Graphics, rim: Graphics, cells: readonly Cell[], [left, right]: readonly [End, End], look: ArenaLook): void {
  const { height: h, width: w } = cells[0].block;
  const heavy = !!(cells[0].state & HEAVY);
  const { colors: [pale, own], split } = madeOf(cells[0].block, look);
  const main = cells[0].state & SHAKING ? HOT : own;
  const skin = SKINS[lookAt(look, cells[0].block).brittleSkin];
  const at = (i: number) => i * w;
  // Tied to something that never breaks: no round end there, it slips underneath.
  const [tuckLeft, tuckRight] = [left === 'tucked', right === 'tucked'];
  const from = tuckLeft ? -TUCK : 0;
  const to = at(cells.length) + (tuckRight ? TUCK : 0);
  const r = Math.min(heavy ? TOUGH_ROUND : skin.round ?? ROUND, (to - from) * 0.45);
  const [a, b] = [left, right].map(end => end === 'tucked' || end === 'seam' ? 0 : r);
  // Free ends and bare sides show the rim. Ends against another kind of tile share one.
  const [x0, x1] = [from + rimOf(left), to - rimOf(right)];
  const last = cells.length - 1;

  segments(cells, (first, next) => {
    const { state } = cells[first];
    const [bare, hanging] = [!!(state & BARE), !!(state & HANGING)];
    const [x, end] = [first ? at(first) : from, next > last ? to : at(next)];
    // Only what sticks out is round: where tiles go on above or below, the side runs straight on.
    const corners = (grow: number): Corners => [
      !first && bare ? Math.max(0, a - grow) : 0, next > last && bare ? Math.max(0, b - grow) : 0,
      next > last && hanging ? Math.max(0, b - grow) : 0, !first && hanging ? Math.max(0, a - grow) : 0,
    ];
    rounded(rim, x, 0, end - x, h, corners(0)).fill(main.edge);
    const [inX, inEnd] = [first ? x : x0, next > last ? x1 : end];
    const [top, bottom] = [bare ? RIM : 0, hanging ? h - RIM : h];
    rounded(g, inX, top, inEnd - inX, bottom - top, corners(RIM))
      .fill(gradient(bare ? main.light : main.main, main.main, main.main, hanging ? mix(main.main, main.dark, 0.8) : main.main));
  });

  skin[heavy ? 'tough' : 'plain'](g, { cells, from: x0, to: x1, tucked: [tuckLeft, tuckRight], r, pale, main });
  cells.forEach(({ state, block }, i) => { if (state & CRACKED) crack(g, at(i), w, h, block.id, main, split); });

  if (left === 'torn') skin.torn(g, rim, 0, h, -1, main);
  if (right === 'torn') skin.torn(g, rim, to, h, 1, main);
}

const rimOf = (end: End) => end === 'tucked' ? 0 : end === 'seam' ? RIM / 2 : RIM;

/** Calls back with the stretches of cells that have the same above and below them. */
function segments(cells: readonly Cell[], draw: (from: number, to: number) => void): void {
  const sides = BARE | HANGING;
  for (let from = 0, i = 1; i <= cells.length; i++) {
    if (i < cells.length && (cells[i].state & sides) === (cells[from].state & sides)) continue;
    draw(from, i);
    from = i;
  }
}

/** What tile `i` has to draw on: inside the rim, and never what is tucked under something. */
export function tileOf({ cells, from, to }: Stretch, i: number): { x: number; y: number; w: number; h: number } {
  const { state, block: { width, height } } = cells[i];
  const [x, y] = [i ? i * width : Math.max(0, from), state & BARE ? RIM : 0];
  return { x, y, w: (i < cells.length - 1 ? (i + 1) * width : Math.min(cells.length * width, to)) - x, h: (state & HANGING ? height - RIM : height) - y };
}

/** Slabs of whatever it is, like chocolate: one raised block per tile, so its weight shows and every tile can be counted. */
function chunks(g: Graphics, stretch: Stretch): void {
  const { cells, main: look } = stretch;
  cells.forEach((_, i) => {
    const { x, y: top, w: wide, h: tall } = tileOf(stretch, i);
    // A dark groove all round, then a slope that is lit from above, then the flat face.
    g.roundRect(x, top, wide, tall, 2).fill({ color: look.dark, alpha: 0.75 });
    g.roundRect(x + 1.5, top + 1, wide - 3, tall - 2.5, 5).fill(gradient(mix(look.light, WHITE, 0.25), look.light, look.main, look.dark));
    g.roundRect(x + 6, top + 7, wide - 12, tall - 13, 3).fill(gradient(look.main, mix(look.main, look.dark, 0.45)));
    g.roundRect(x + 5, top + 2.5, wide - 13, 3, 1.5).fill({ color: WHITE, alpha: 0.75 });
  });
}

/** Split right through, wide enough to see from across the arena. */
function crack(g: Graphics, x: number, w: number, h: number, id: number, look: Vinyl, split: number): void {
  // Half of them lean the other way, so a cracked stretch doesn't look like a pattern.
  const at = ([px, py]: readonly [number, number]) => [x + (id % 2 ? 1 - px : px) * w, 1.25 + py * (h - 2.5)];
  const line = [[0.14, 0], [0.7, 0], [0.62, 0.19], [0.97, 0.27], [0.68, 0.4], [0.82, 0.58], [0.56, 0.76], [0.68, 1], [0.32, 1], [0.24, 0.7], [0.44, 0.56], [0.34, 0.47], [0.03, 0.6], [0.26, 0.27]] as const;
  g.poly(line.flatMap(at)).fill(split).stroke({ color: look.edge, width: 2.5, join: 'round' });
}

/** Foam: welded cells with a pale band now and then, wet on top. */
function foamSkin(g: Graphics, { cells, from, to, tucked: [tuckLeft, tuckRight], r, pale, main }: Stretch): void {
  const { height: h, width: w } = cells[0].block;
  const at = (i: number) => i * w;
  cells.forEach((cell, i) => {
    if (!cell.pale || cell.state & SHAKING) return;
    // A band all the way round the float.
    const [bare, hanging] = [cell.state & BARE, cell.state & HANGING];
    const [top, low] = [bare ? RIM : 0, hanging ? h - RIM : h];
    const [x, end] = [i ? at(i) - 1 : from, i < cells.length - 1 ? at(i + 1) + 1 : to];
    const [a, b] = [i || tuckLeft ? 0 : Math.max(0, r - RIM), i < cells.length - 1 || tuckRight ? 0 : Math.max(0, r - RIM)];
    rounded(g, x, top, end - x, low - top, [bare ? a : 0, bare ? b : 0, hanging ? b : 0, hanging ? a : 0])
      .fill(gradient(bare ? pale.light : pale.main, pale.main, pale.main, hanging ? pale.dark : pale.main));
  });

  // Welds between cells, pinched at the top where the skin shows, and along whatever lies on top.
  cells.forEach(({ state }, i) => { if (!(state & BARE)) g.moveTo(i ? at(i) : Math.max(0, from), 0).lineTo(i < cells.length - 1 ? at(i + 1) : Math.min(at(cells.length), to), 0); });
  for (let i = 1; i < cells.length; i++) {
    const both = cells[i].state & cells[i - 1].state;
    const x = at(i);
    g.moveTo(x, both & BARE ? 4 : 1).quadraticCurveTo(x + 4, h / 2, x, both & HANGING ? h - 3 : h);
    if (both & BARE) g.moveTo(x - 6, 1.5).quadraticCurveTo(x, 3, x, 8).quadraticCurveTo(x, 3, x + 6, 1.5);
  }
  if (cells.length > 1 || !(cells[0].state & BARE)) g.stroke({ color: main.edge, width: 2, alpha: 0.42, cap: 'round', join: 'round' });

  // Light along the underside and a long wet shine on top.
  stretches(cells, HANGING, (a, b) => {
    const [x, end] = [at(a) + r, at(b) - r];
    if (end - x > 6) g.roundRect(x, h - 9.5, end - x, 3, 1.5).fill({ color: main.light, alpha: 0.55 });
  });
  stretches(cells, BARE, (a, b) => {
    for (let i = a; i < b;) {
      const next = Math.min(b, i + 4 - i % 4);
      const x = at(i) + (i ? 6 : r * 0.8);
      const end = at(next) - (next === cells.length ? r : 11);
      if (end - x > 8) g.roundRect(x, 6.5, end - x, 5, 2.5).fill({ color: WHITE, alpha: 0.85 });
      if (next < cells.length && end - x > 8) g.circle(end + 5, 9, 2.3).fill({ color: WHITE, alpha: 0.85 });
      i = next;
    }
  });
}

/** Pastry: scalloped cream frosting drip along bare top edges and subtle sponge crumb layers underneath. */
function pastrySkin(g: Graphics, { cells, from, to, tucked: [tuckLeft, tuckRight], r, pale, main }: Stretch): void {
  const { height: h, width: w } = cells[0].block;
  const at = (i: number) => i * w;
  const shaking = !!(cells[0].state & SHAKING);
  const frosting = shaking ? main : pale;

  // Sponge cream layer through the middle of the cake.
  const layerY = h * 0.56;
  const layerH = Math.max(3, h * 0.14);
  const insetL = tuckLeft ? 0 : Math.max(0, r * 0.5);
  const insetR = tuckRight ? 0 : Math.max(0, r * 0.5);
  if (to - from > insetL + insetR + 4) {
    g.rect(from + insetL, layerY, to - from - insetL - insetR, layerH).fill({ color: frosting.main, alpha: shaking ? 0.45 : 0.72 });
  }

  // Subtle sponge crumb dots and cell seams.
  cells.forEach(({ block, state }, i) => {
    const cx = at(i);
    const seed = block.id * 17.3 + i * 5.7;
    const top = state & BARE ? Math.min(h * 0.52, 16) : 5;
    const bottom = state & HANGING ? h - RIM - 3 : h - 3;
    if (bottom > top + 4) {
      for (let d = 0; d < 3; d++) {
        const u = Math.abs(Math.sin(seed + d * 3.1));
        const v = Math.abs(Math.sin(seed * 1.7 + d * 7.3));
        const dx = cx + 6 + u * Math.max(2, w - 12);
        const dy = top + v * (bottom - top);
        if (dx > from + 3 && dx < to - 3) g.circle(dx, dy, 1.4 + (d % 2) * 0.5).fill({ color: main.dark, alpha: 0.36 });
      }
    }
    if (i > 0) g.moveTo(cx, state & BARE ? 10 : 1).lineTo(cx, state & HANGING ? h - RIM : h).stroke({ color: main.edge, width: 1.5, alpha: 0.25 });
  });

  // Scalloped cream frosting drip along bare top stretches.
  stretches(cells, BARE, (a, b) => {
    const startX = a === 0 ? from : at(a);
    const endX = b === cells.length ? to : at(b);
    const topL = a === 0 && !tuckLeft ? Math.max(0, r - RIM) : 0;
    const topR = b === cells.length && !tuckRight ? Math.max(0, r - RIM) : 0;
    const dripBase = Math.min(h - RIM - 4, RIM + 7.5);
    if (endX - startX < 6 || dripBase <= RIM + 2) return;
    g.moveTo(startX + topL, RIM).lineTo(endX - topR, RIM);
    if (topR > 0) g.quadraticCurveTo(endX, RIM, endX, Math.min(dripBase, RIM + topR));
    g.lineTo(endX, dripBase);
    // Scallops from right to left across each cell.
    const scallops = Math.max(1, Math.round((endX - startX) / (w * 0.5)));
    const step = (endX - startX) / scallops;
    for (let s = 0; s < scallops; s++) {
      const sx1 = endX - s * step;
      const sx0 = endX - (s + 1) * step;
      const depth = 3 + ((s + cells[a].block.id) % 3) * 1.8;
      const midY = Math.min(h - RIM - 2, dripBase + depth);
      g.quadraticCurveTo((sx0 + sx1) * 0.5, midY, sx0, dripBase);
    }
    if (topL > 0) g.lineTo(startX, Math.min(dripBase, RIM + topL)).quadraticCurveTo(startX, RIM, startX + topL, RIM);
    g.closePath().fill(gradient(WHITE, frosting.light, frosting.main));
    g.stroke({ color: frosting.dark, width: 1.6, alpha: 0.55, join: 'round' });
    const shineL = startX + Math.max(6, topL + 2);
    const shineR = endX - Math.max(6, topR + 2);
    if (shineR - shineL > 8) g.roundRect(shineL, RIM + 2, shineR - shineL, 3.2, 1.6).fill({ color: WHITE, alpha: 0.85 });
  });

  stretches(cells, HANGING, (a, b) => {
    const [x, end] = [at(a) + r, at(b) - r];
    if (end - x > 6) g.roundRect(x, h - 9, end - x, 2.8, 1.4).fill({ color: main.light, alpha: 0.45 });
  });
}

/** Crate: slatted breakable wooden planks with diagonal cross-braces per cell. */
function crateSkin(g: Graphics, { cells, from, to, main }: Stretch): void {
  const { height: h, width: w } = cells[0].block;
  const at = (i: number) => i * w;
  cells.forEach(({ state, block }, i) => {
    const [x, end] = [i ? at(i) : Math.max(0, from), i < cells.length - 1 ? at(i + 1) : Math.min(at(cells.length), to)];
    const [top, bottom] = [state & BARE ? RIM : 0, state & HANGING ? h - RIM : h];
    const [wide, tall] = [end - x, bottom - top];
    if (wide < 8 || tall < 8) return;
    // Horizontal wooden slats inside the cell.
    for (const frac of [0.34, 0.67]) {
      const sy = top + tall * frac;
      g.moveTo(x + 2, sy).lineTo(end - 2, sy).stroke({ color: main.edge, width: 1.5, alpha: 0.45 });
    }
    // Diagonal cross-brace bar (alternating lean by cell id for crisp smashable look).
    const pad = 4;
    const flip = (block.id + i) % 2 === 1;
    const [bx0, by0, bx1, by1] = flip
      ? [end - pad, top + pad, x + pad, bottom - pad]
      : [x + pad, top + pad, end - pad, bottom - pad];
    g.moveTo(bx0, by0).lineTo(bx1, by1).stroke({ color: main.edge, width: 5.5, alpha: 0.55, cap: 'round' });
    g.moveTo(bx0, by0).lineTo(bx1, by1).stroke({ color: mix(main.light, main.main, 0.4), width: 3.2, cap: 'round' });
    // Top rail highlight and corner nails.
    g.moveTo(x + 3, top + 2).lineTo(end - 3, top + 2).stroke({ color: main.light, width: 2, alpha: 0.65, cap: 'round' });
    if (wide >= 18 && tall >= 16) {
      for (const nx of [x + 5, end - 5]) {
        for (const ny of [top + 5, bottom - 5]) g.circle(nx, ny, 1.5).fill({ color: main.edge, alpha: 0.72 });
      }
    }
    if (i > 0) g.moveTo(x, top + 1).lineTo(x, bottom - 1).stroke({ color: main.edge, width: 2, alpha: 0.6 });
  });
}

/** Old boards in an iron frame, bolted at the corners. */
function ironbound(g: Graphics, stretch: Stretch): void {
  const { cells, main: look } = stretch;
  const iron = cells[0].state & SHAKING ? look.main : mix(look.edge, 0x9aa8bc, 0.7);
  const lit = mix(iron, WHITE, 0.4);
  cells.forEach((_, i) => {
    const { x, y, w, h } = tileOf(stretch, i);
    g.rect(x, y, w, h).fill(look.edge);
    g.roundRect(x + 1, y + 1, w - 2, h - 2, 3).fill(gradient(lit, iron, mix(iron, look.edge, 0.5)));
    // The boards lie deeper than the frame.
    const [l, t, wide, tall] = [x + 5.5, y + 5.5, w - 11, h - 11];
    g.rect(l - 1.2, t - 1.2, wide + 2.4, tall + 2.4).fill(look.edge);
    for (let n = 0; n < 3; n++) {
      const at = t + tall * n / 3;
      g.rect(l, at, wide, tall / 3 - 1.2).fill(n === 1 ? look.main : mix(look.main, look.light, 0.45));
    }
    g.moveTo(x + 4, y + 2.2).lineTo(x + w - 4, y + 2.2).stroke({ color: mix(lit, WHITE, 0.4), width: 1.6, alpha: 0.8 });
    for (const bx of [x + 5, x + w - 5]) for (const by of [y + 5, y + h - 5]) g.circle(bx, by, 2.6).fill(look.edge).circle(bx - 0.4, by - 0.5, 1.6).fill(mix(lit, WHITE, 0.35));
  });
}

/** Snapped boards: long splinters, pale inside. */
function splintered(g: Graphics, rim: Graphics, x: number, h: number, side: number, look: Vinyl): void {
  for (const [top, low, long, tip] of [[0.12, 0.34, 11, 0.2], [0.36, 0.52, 6, 0.48], [0.55, 0.68, 13, 0.6], [0.7, 0.88, 8, 0.82]]) {
    const shape = [x - side * 4, h * top, x + side * long * 0.45, h * (top + 0.02), x + side * long, h * tip, x + side * long * 0.3, h * low, x - side * 4, h * low];
    rim.poly(shape).stroke({ color: look.edge, width: 4.5, join: 'round' });
    g.poly(shape).fill(mix(look.light, 0xffe9c4, 0.4));
    g.moveTo(x - side * 4, h * (top + low) / 2).lineTo(x + side * long * 0.5, h * tip);
  }
  g.stroke({ color: look.dark, width: 1.5, alpha: 0.8, cap: 'round' });
}

/** Crystal: faceted translucent ice/glass segments with crisp internal fracture seams per cell. */
function crystalSkin(g: Graphics, { cells, from, to, tucked: [tuckLeft, tuckRight], r, pale, main }: Stretch): void {
  const { height: h, width: w } = cells[0].block;
  const at = (i: number) => i * w;
  // Alternating pale crystal tint on band cells (unless shaking hot).
  cells.forEach((cell, i) => {
    if (!cell.pale || cell.state & SHAKING) return;
    const [bare, hanging] = [cell.state & BARE, cell.state & HANGING];
    const [top, low] = [bare ? RIM : 0, hanging ? h - RIM : h];
    const [x, end] = [i ? at(i) : from, i < cells.length - 1 ? at(i + 1) : to];
    const [a, b] = [i || tuckLeft ? 0 : Math.max(0, r - RIM), i < cells.length - 1 || tuckRight ? 0 : Math.max(0, r - RIM)];
    rounded(g, x, top, end - x, low - top, [bare ? a : 0, bare ? b : 0, hanging ? b : 0, hanging ? a : 0])
      .fill(gradient(bare ? pale.light : pale.main, pale.main, pale.main, hanging ? pale.dark : pale.main));
  });

  // Faceted planes and crisp internal fracture seams per cell.
  cells.forEach(({ state, block }, i) => {
    const [x, end] = [i ? at(i) : Math.max(0, from), i < cells.length - 1 ? at(i + 1) : Math.min(at(cells.length), to)];
    const [top, bottom] = [state & BARE ? RIM : 0, state & HANGING ? h - RIM : h];
    const [wide, tall] = [end - x, bottom - top];
    if (wide < 8 || tall < 8) return;
    const padX = i === 0 && !tuckLeft ? Math.min(6, r * 0.45) : 1.5;
    const padR = i === cells.length - 1 && !tuckRight ? Math.min(6, r * 0.45) : 1.5;
    const [fx0, fx1] = [x + padX, end - padR];
    if (fx1 - fx0 < 6) return;
    const tilt = (block.id + i) % 2 === 0 ? 0.34 : 0.66;
    const splitTop = fx0 + (fx1 - fx0) * tilt;
    const splitBot = fx0 + (fx1 - fx0) * (1 - tilt);
    // Upper specular facet and lower shaded facet.
    g.poly([fx0, top + 1, splitTop, top + 1, splitBot, bottom - 1, fx0, bottom - 1]).fill({ color: WHITE, alpha: 0.28 });
    g.poly([splitTop, top + 1, fx1, top + 1, fx1, bottom - 1, splitBot, bottom - 1]).fill({ color: main.dark, alpha: 0.22 });
    // Crisp internal fracture seam.
    g.moveTo(splitTop, top + 2).lineTo(splitBot, bottom - 2).stroke({ color: WHITE, width: 1.6, alpha: 0.6, cap: 'round' });
    g.moveTo(splitTop + 1.4, top + 2).lineTo(splitBot + 1.4, bottom - 2).stroke({ color: main.edge, width: 1, alpha: 0.2, cap: 'round' });
    if (i > 0) {
      g.moveTo(x, top + 1).lineTo(x, bottom - 1).stroke({ color: main.edge, width: 2.2, alpha: 0.75 });
      g.moveTo(x + 1.5, top + 2).lineTo(x + 1.5, bottom - 2).stroke({ color: WHITE, width: 1.2, alpha: 0.55 });
    }
  });

  // Bright frosted top edge and icy underside gleam.
  stretches(cells, BARE, (a, b) => {
    const startX = at(a) + (a === 0 ? Math.max(6, r * 0.75) : 3);
    const endX = at(b) - (b === cells.length ? Math.max(6, r * 0.75) : 3);
    if (endX - startX > 6) g.roundRect(startX, RIM + 1.5, endX - startX, 3.5, 1.75).fill({ color: WHITE, alpha: 0.88 });
  });
  stretches(cells, HANGING, (a, b) => {
    const [x, end] = [at(a) + r, at(b) - r];
    if (end - x > 6) g.roundRect(x, h - 8.5, end - x, 2.5, 1.25).fill({ color: WHITE, alpha: 0.48 });
  });
}

/** A block of ice cut like a gem, so deep that it goes dark in the middle. */
function thickIce(g: Graphics, stretch: Stretch): void {
  const { cells, main: look } = stretch;
  cells.forEach(({ block }, i) => {
    const { x, y, w, h } = tileOf(stretch, i);
    const [l, t, r, b] = [x + 1.5, y + 1.5, x + w - 1.5, y + h - 1.5];
    const [il, it, ir, ib] = [l + 6, t + 6, r - 6, b - 6];
    g.rect(x, y, w, h).fill(look.edge);
    g.poly([l, t, r, t, ir, it, il, it]).fill(mix(look.light, WHITE, 0.6));
    g.poly([l, t, il, it, il, ib, l, b]).fill(look.light);
    g.poly([r, t, r, b, ir, ib, ir, it]).fill(mix(look.main, look.dark, 0.35));
    g.poly([l, b, il, ib, ir, ib, r, b]).fill(look.dark);
    g.rect(il, it, ir - il, ib - it).fill(gradient(look.main, mix(look.main, look.dark, 0.6)));
    // Light that got caught inside, now and then the other way round.
    const at = (f: number) => block.id % 2 ? ir - (ir - il) * f : il + (ir - il) * f;
    g.poly([at(0.12), ib, at(0.62), it, at(0.88), it, at(0.38), ib]).fill({ color: look.light, alpha: 0.5 });
    g.moveTo(l + 1, t + 1).lineTo(il, it).lineTo(ir, it).stroke({ color: WHITE, width: 1.4, alpha: 0.75, join: 'round' });
  });
}

/** Broken ice: long sharp points, one side of each in the light. */
function shattered(g: Graphics, rim: Graphics, x: number, h: number, side: number, look: Vinyl): void {
  for (const [top, low, long, tip] of [[0.1, 0.36, 8, 0.16], [0.32, 0.66, 14, 0.52], [0.64, 0.9, 9, 0.84]]) {
    const [back, out] = [x - side * 4, x + side * long];
    rim.poly([back, h * top, out, h * tip, back, h * low]).stroke({ color: look.edge, width: 4.5, join: 'round' });
    g.poly([back, h * top, out, h * tip, back, h * low]).fill(look.main);
    g.poly([back, h * top, out, h * tip, back, h * (top + low) / 2]).fill(mix(look.light, WHITE, 0.5));
  }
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
