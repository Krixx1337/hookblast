import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { TRUNK } from '../sim/arenas/grid';
import { TILE } from '../sim/tuning';
import type { Block } from '../sim/types';
import type { Vinyl } from './arenas/look';
import { edgeFade } from './floors';
import type { History } from './history';
import { gradient, INK, mix, WHITE } from './style';

/** Slim and lime, or fat and deep green: the same everywhere, so it only has to be learned once. */
export const THIN: Vinyl = { light: 0xf6ffb0, main: 0xcfe858, dark: 0x8fb52a, edge: 0x3d5a14 };
export const THICK: Vinyl = { light: 0x7fe08a, main: 0x2f9d55, dark: 0x14623d, edge: 0x082f24 };
/** The inside, wherever it was cut. */
const PITH = 0xfff6d6;

/** Whether this is drawn as logs: whatever hangs there to come down, except for bamboo with something above it. */
export const isLog = ({ kind, stem, load }: Pick<Block, 'kind' | 'stem' | 'load'>): boolean =>
  (kind === 'solid' || kind === 'brittle') && load !== undefined && Math.abs(load) < TRUNK && stem === undefined;

/** Whether this is drawn as bamboo: anything breakable in a garden, and whatever holds up a load anywhere. */
export const isBamboo = (block: Pick<Block, 'kind' | 'stem' | 'load'>, garden = false): boolean =>
  block.kind === 'brittle' && !isLog(block) && (garden || block.stem !== undefined || block.load !== undefined);

/** How a piece ends: grown on into the next, against something solid, tied to its load, sliced off, or in the open. */
export type End = 'joined' | 'butt' | 'tied' | 'cut' | 'open';

/** One breakable piece, and what it touched while everything was whole. */
export interface Stalk {
  block: Block;
  /** Upright, or lying down. */
  upright: boolean;
  /** Above and below, or to the left and right. */
  before?: Block;
  after?: Block;
}

const near = (a: number, b: number) => Math.abs(a - b) < 1.5;
const over = (a: Block, b: Block) => near(a.y + a.height, b.y) && Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > Math.min(a.width, b.width) / 2;
const beside = (a: Block, b: Block) => near(a.x + a.width, b.x) && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > Math.min(a.height, b.height) / 2;

/** Works out which way each piece grows, and its neighbours along the way. */
export function stalksOf(blocks: readonly Block[], garden = false): Stalk[] {
  const firm = blocks.filter(({ kind }) => kind !== 'anchor' && kind !== 'weight');
  const like = (block: Block, other?: Block) => !!other && isBamboo(other, garden)
    && (other.stem === block.stem || block.stem !== undefined && other.load === block.stem || other.stem !== undefined && other.stem === block.load);
  return blocks.filter(block => isBamboo(block, garden)).map(block => {
    const [above, below] = [firm.find(other => over(other, block)), firm.find(other => over(block, other))];
    const [left, right] = [firm.find(other => beside(other, block)), firm.find(other => beside(block, other))];
    const rows = Number(like(block, left)) + Number(like(block, right));
    const columns = Number(like(block, above)) + Number(like(block, below));
    // Whatever carries something stands. The rest follows its neighbours, and a loner whatever it is stuck between.
    const upright = block.stem !== undefined || block.load !== undefined || (block.width !== block.height ? block.height > block.width : columns !== rows ? columns > rows : !(left && right));
    return upright ? { block, upright, before: above, after: below } : { block, upright, before: left, after: right };
  });
}

export function endOf({ block, upright }: Stalk, next: Block | undefined, garden = false): End {
  if (!next) return 'open';
  if (isBamboo(next, garden)) return next.broken ? 'cut' : 'joined';
  // A load may be gone by now, or on its way down.
  const touching = !next.broken && (upright ? over(next, block) || over(block, next) : beside(next, block) || beside(block, next));
  if (!touching) return next.load !== undefined && next.load === block.stem ? 'cut' : 'open';
  return next.load !== undefined && next.load === block.stem ? 'tied' : 'butt';
}

const drawings = new Map<string, GraphicsContext>();
const round = { cap: 'round', join: 'round' } as const;

/** How far a clean cut runs down from one side to the other. */
const SLANT = 13;

/** One cane from `top` to `bottom`, `x` to `x + w`. Cut ends run the same way, so two halves would fit again. */
function cane(g: GraphicsContext, x: number, w: number, long: number, before: End, after: End, look: Vinyl, offset = 0): void {
  const slant = (at: number) => SLANT * (at / TILE);
  const top = before === 'cut' ? [slant(x), slant(x + w)] : [0, 0];
  const bottom = after === 'cut' ? [long - SLANT + slant(x), long - SLANT + slant(x + w)] : [long, long];
  const shape = [x, top[0], x + w, top[1], x + w, bottom[1], x, bottom[0]];
  g.poly(shape).fill(look.main);
  // Round: light down one side, dark down the other.
  g.poly([x + w * 0.62, top[1], x + w, top[1], x + w, bottom[1], x + w * 0.62, bottom[1] - 1]).fill(look.dark);
  g.poly([x + w * 0.16, top[0] + 2, x + w * 0.4, top[0] + 3, x + w * 0.4, bottom[0], x + w * 0.16, bottom[0] - 1]).fill(look.light);
  g.moveTo(x, top[0]).lineTo(x, bottom[0]).moveTo(x + w, top[1]).lineTo(x + w, bottom[1]).stroke({ color: look.edge, width: 3, ...round });
  // A joint in every tile, never quite level with the next cane's.
  for (let y = TILE * 0.62 + offset; y < long - 4; y += TILE) {
    g.moveTo(x - 1, y).lineTo(x + w + 1, y).stroke({ color: look.edge, width: 6, cap: 'round' });
    g.moveTo(x + 0.5, y - 0.5).lineTo(x + w - 0.5, y - 0.5).stroke({ color: look.light, width: 2.4, cap: 'round' });
  }
  for (const [end, [a, b], side] of [[before, top, 1], [after, bottom, -1]] as const) {
    if (end === 'joined') continue;
    if (end === 'cut') {
      g.poly([x, a, x + w, b, x + w, b + side * 5, x, a + side * 5]).fill(PITH);
      g.moveTo(x, a).lineTo(x + w, b).stroke({ color: look.edge, width: 3, ...round });
    } else g.moveTo(x, a).lineTo(x + w, b).stroke({ color: look.edge, width: 3.5, ...round });
  }
}

/** Two turns of rope and a knot. `y` is the middle. */
function rope(g: GraphicsContext, y: number, w: number): void {
  g.roundRect(-3, y - 7, w + 6, 14, 5).fill(0xf0b24a).stroke({ color: INK, width: 2.6 });
  for (let x = 3; x < w; x += 7) g.moveTo(x, y + 5).lineTo(x + 5, y - 5);
  g.stroke({ color: 0x9a5a1c, width: 2, cap: 'round' });
}

/** Upright, from its top left corner. */
export function bambooArt(w: number, long: number, thick: boolean, before: End, after: End, cracked = false): GraphicsContext {
  const key = [w, long, thick, before, after, cracked].join();
  let g = drawings.get(key);
  if (g) return g;
  drawings.set(key, g = new GraphicsContext());
  if (thick) {
    cane(g, 1.5, w - 3, long, before, after, THICK);
    // Fat double rings: this one takes two.
    for (let y = TILE * 0.62; y < long - 4; y += TILE) g.moveTo(0, y - 7).lineTo(w, y - 7).stroke({ color: THICK.edge, width: 4.5, cap: 'round' });
  } else {
    const each = w / 3;
    [0, 1, 2].forEach(i => cane(g!, i * each + 1.5, each - 3, long, before, after, THIN, [0, -9, 5][i]));
  }
  if (cracked) {
    // Half way through already: a wedge out of one side.
    const y = long / 2;
    g.poly([-2, y - 14, w * 0.72, y + 5, -2, y + 12]).fill(PITH).stroke({ color: THICK.edge, width: 3, join: 'round' });
    g.moveTo(w * 0.7, y + 5).lineTo(w * 0.92, y + 8).stroke({ color: THICK.edge, width: 2.5, cap: 'round' });
  }
  if (before === 'tied') rope(g, 9, w);
  if (after === 'tied') rope(g, long - 9, w);
  return g;
}

interface Piece extends Stalk { art: Graphics; state: number; phase: number }
const ENDS: readonly End[] = ['joined', 'butt', 'tied', 'cut', 'open'];

/** Every piece of bamboo that still stands. Only swaps drawings, so cutting costs next to nothing. */
export class Bamboo {
  readonly view = new Container();
  private readonly pieces: Piece[];
  private readonly spot = { x: 0, y: 0 };
  private time = 0;

  constructor(blocks: readonly Block[], private readonly garden = false) {
    this.pieces = stalksOf(blocks, garden).map(stalk => ({ ...stalk, art: this.view.addChild(new Graphics()), state: -1, phase: stalk.block.id * 2.4 }));
  }

  /** Whether this piece stands. Undefined when it isn't bamboo. */
  upright(id: number): boolean | undefined {
    return this.pieces.find(({ block }) => block.id === id)?.upright;
  }

  update(history: History, alpha: number, dt: number, tick = 0): void {
    this.time += dt;
    for (const piece of this.pieces) {
      const { block, upright, art } = piece;
      art.visible = !block.broken;
      if (block.broken) continue;
      const [before, after] = [endOf(piece, piece.before, this.garden), endOf(piece, piece.after, this.garden)];
      const state = ENDS.indexOf(before) + ENDS.indexOf(after) * 5 + (block.cracked ? 25 : 0) + (block.tough ? 50 : 0);
      if (state !== piece.state) {
        piece.state = state;
        const [w, long] = upright ? [block.width, block.height] : [block.height, block.width];
        art.context = bambooArt(w, long, !!block.tough, before, after, block.cracked);
        art.rotation = upright ? 0 : -Math.PI / 2;
      }
      const { spot } = this;
      if (block.load !== undefined) history.at('b' + block.id, block, alpha, spot);
      else if (block.velocity) {
        history.at('b' + block.id, block, alpha, spot);
        art.alpha = edgeFade(spot.x, block.width, block.width, block.velocity.x);
      } else [spot.x, spot.y] = [block.x, block.y];
      const creaks = !block.falling && block.creaksUntil !== undefined && block.creaksUntil > tick;
      const shake = block.crumbleAt !== undefined || creaks ? 2 : 0;
      art.position.set(spot.x + Math.sin(this.time * 61 + piece.phase) * shake, spot.y + (upright ? 0 : block.height) + Math.sin(this.time * 47 + piece.phase) * shake);
    }
  }
}

interface Cutting { view: Graphics; vx: number; vy: number; spin: number; age: number; life: number }
const MOST_CUTTINGS = 36;

/** What was cut off tumbles out of the picture. */
export class Cuttings {
  readonly view = new Container();
  private readonly live: Cutting[] = [];
  private readonly spare: Graphics[] = [];

  /** Two halves of one piece hop apart, away from `side`: -1 or 1. */
  add({ x, y, width, height, tough }: Block, upright: boolean, side: number): void {
    const [w, long] = upright ? [width, height] : [height, width];
    for (const first of [true, false]) {
      if (this.live.length >= MOST_CUTTINGS) return;
      const view = this.spare.pop() ?? this.view.addChild(new Graphics());
      view.context = bambooArt(w, long / 2 + SLANT / 2, !!tough, first ? 'open' : 'cut', first ? 'cut' : 'open');
      view.pivot.set(w / 2, long / 4);
      view.visible = true;
      const along = (first ? -1 : 1) * long / 4;
      view.position.set(x + width / 2 + (upright ? 0 : along), y + height / 2 + (upright ? along : 0));
      view.rotation = upright ? 0 : -Math.PI / 2;
      const wild = 0.7 + Math.random() * 0.6;
      this.live.push({ view, vx: side * (first ? 230 : 110) * wild, vy: (first ? -420 : -210) * wild, spin: side * (first ? 9 : -6) * wild, age: 0, life: 0.95 });
    }
  }

  advance(dt: number): void {
    let kept = 0;
    for (const cutting of this.live) {
      const { view } = cutting;
      cutting.age += dt;
      if (cutting.age >= cutting.life) {
        view.visible = false;
        this.spare.push(view);
        continue;
      }
      cutting.vy += 1500 * dt;
      view.x += cutting.vx * dt;
      view.y += cutting.vy * dt;
      view.rotation += cutting.spin * dt;
      view.alpha = Math.min(1, (cutting.life - cutting.age) * 5);
      this.live[kept++] = cutting;
    }
    this.live.length = kept;
  }

  get count(): number {
    return this.live.length;
  }
}

/** Whole boulders, mortared together, with moss on top. Nobody would try to cut that. */
export function stone(g: Graphics, w: number, h: number, look: Vinyl, seed: number): void {
  const roll = (n: number) => { const v = Math.sin(seed * 12.9 + n * 78.2) * 43758.5; return v - Math.floor(v); };
  g.roundRect(0, 0, w, h, Math.min(9, w * 0.3, h * 0.3)).fill(gradient(look.main, look.dark)).stroke({ color: look.edge, width: 4, alignment: 1 });
  const rows = Math.max(1, Math.round(h / 34));
  const tall = h / rows;
  let n = 0;
  for (let row = 0; row < rows; row++) {
    for (let x = 0; x < w - 1;) {
      let wide = Math.min(w - x, 46 + roll(n++) * 40);
      if (w - x - wide < 26) wide = w - x;
      const tint = mix(look.main, roll(n) > 0.5 ? look.light : look.dark, 0.15 + roll(n + 0.5) * 0.3);
      g.roundRect(x + 2.5, row * tall + 2.5, wide - 5, tall - 5, Math.min(11, wide * 0.3)).fill(tint);
      g.moveTo(x + 11, row * tall + 7).lineTo(x + wide - 14, row * tall + 7).stroke({ color: look.light, width: 3, alpha: 0.75, cap: 'round' });
      if (roll(n + 0.2) > 0.72) g.ellipse(x + wide * 0.55, row * tall + tall * 0.62, 9, 4.5).fill({ color: MOSS, alpha: 0.75 });
      x += wide;
    }
  }
  if (w < 50) return;
  // It hangs over the edge in tufts, and never sticks out above what you stand on.
  g.moveTo(0, 7).lineTo(0, 0).lineTo(w, 0).lineTo(w, 7);
  for (let x = w; x > 0;) {
    const next = Math.max(0, x - 17 - roll(n++) * 20);
    g.quadraticCurveTo((x + next) / 2, 11 + roll(n) * 13, next, 7);
    x = next;
  }
  g.closePath().fill(MOSS).stroke({ color: 0x1f4a3c, width: 2.4, alpha: 0.8, join: 'round' });
  g.roundRect(8, 1.5, w - 16, 2.6, 1.3).fill({ color: mix(MOSS, WHITE, 0.5), alpha: 0.8 });
}
const MOSS = 0x5d9c72;
