import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics } from 'pixi.js';
import { BELT, DT, REGROW_TICKS, TILE } from '../sim/tuning';
import type { Block, Round, Size } from '../sim/types';
import type { ArenaLook, TileLook, Vinyl } from './arenas/look';
import { Bamboo } from './bamboo';
import { bell, openSides } from './bell';
import { driftFade, Floors, ROUND } from './floors';
import type { History } from './history';
import { isBamboo, isLoad, lookAt, madeOf } from './materials';
import { gloss, ice, marble, metal, vinyl, wood, type Box } from './solids';
import { Spring } from './spring';
import { basalt, stone } from './stone';
import { clamp01, gradient, HOOKABLE, INK, mix, WHITE } from './style';
import { teardown } from './teardown';
import { hungBy, lash, timber, type Hung } from './timber';
import { turf } from './turf';

/** One fat, shiny, air-filled cell. */
function cell(g: Graphics, w: number, h: number, r: number, look: Vinyl) {
  g.roundRect(0, 0, w, h, r).fill(gradient(look.light, look.main, look.main, look.dark));
  g.roundRect(4, h * 0.74, w - 8, h * 0.13, h * 0.065).fill({ color: look.light, alpha: 0.5 });
}

/** Floors and walls that stay where they are are one drawing. */
const isFixed = ({ kind, velocity, load }: Block): boolean => kind === 'solid' && !velocity && load === undefined;

/** Bumpers are the same in every arena, and nothing else is this pink with arrows. */
const BUMPER: Vinyl = { light: 0xff8cca, main: 0xff2f93, dark: 0xc90f68, edge: 0x6e0a45 };
/** One arrow for about this much of a side. */
const ARROW_EVERY = TILE * 3;

/** Arrows point out of every side, as every side throws you back. */
function bumper(g: Graphics, w: number, h: number) {
  g.roundRect(0, 0, w, h, ROUND).fill(gradient(BUMPER.light, BUMPER.main, BUMPER.main, BUMPER.dark));
  const thin = Math.min(w, h);
  const slim = thin < TILE * 1.5;
  // How far the tip is from the edge, how far the arms go back and out, and how thick they are.
  const [tip, back, out, width] = slim ? [7.5, 4, 9, 3.5] : thin < TILE * 2.5 ? [11, 6, 7, 4.5] : [15, 9, 12, 6];
  const arrow = (x: number, y: number, dx: number, dy: number) => g
    .moveTo(x - dx * back - dy * out, y - dy * back - dx * out).lineTo(x, y).lineTo(x - dx * back + dy * out, y - dy * back + dx * out);
  const along = (length: number, draw: (at: number) => void) => {
    const count = Math.max(1, Math.round(length / ARROW_EVERY));
    for (let i = 0; i < count; i++) draw(length * (i + 0.5) / count);
  };
  // The ends of a slim one have no room for any.
  if (!slim || w >= h) along(w, x => { arrow(x, tip, 0, -1); arrow(x, h - tip, 0, 1); });
  if (!slim || h > w) along(h, y => { arrow(tip, y, -1, 0); arrow(w - tip, y, 1, 0); });
  g.stroke({ color: WHITE, width, cap: 'round', join: 'round' });
  g.roundRect(0, 0, w, h, ROUND).stroke({ color: BUMPER.edge, width: 4, alignment: 1 });
}

function raft(g: Graphics, w: number, h: number, look: Vinyl) {
  cell(g, w, h, 12, look);
  const count = Math.max(3, Math.round(w / 26)) | 1;
  for (let i = 1; i < count; i += 2) g.rect(w * i / count, 2, w / count, h - 4).fill({ color: WHITE, alpha: 0.85 });
  gloss(g, 20, 6, w - 52, 6);
  g.roundRect(0, 0, w, h, 12).stroke({ color: look.edge, width: 3.5, alignment: 1 });
  // Fat bolsters at the ends make it the one piece that clearly floats and never pops.
  for (const x of [0, w - 18]) {
    g.roundRect(x, 0, 18, h, 9).fill(gradient(look.light, look.main, look.dark)).stroke({ color: look.edge, width: 3.5, alignment: 1 });
    g.roundRect(x + 5, 6, 4, h * 0.4, 2).fill({ color: WHITE, alpha: 0.8 });
  }
}

export function hookRing(g: Graphics, x: number, y: number, r: number) {
  g.circle(x, y, r).stroke({ color: INK, width: 9 }).circle(x, y, r).stroke({ color: HOOKABLE, width: 4.5 });
  g.beginPath().arc(x, y, r, 3.5, 4.6).stroke({ color: WHITE, width: 2, cap: 'round' });
}

/** A long hold is a white pole with a hook ring every so often, solid from end to end. */
function beam(g: Graphics, w: number, h: number) {
  g.roundRect(0, 0, w, h, h / 2).fill(gradient(0xffffff, 0xb4c3de, 0x6d7fa8)).stroke({ color: INK, width: 3.5, alignment: 1 });
  g.roundRect(h / 2, 5, w - h, 4, 2).fill({ color: WHITE, alpha: 0.9 });
  const count = Math.max(2, Math.round(w / 64));
  for (let i = 0; i < count; i++) hookRing(g, w * (i + 0.5) / count, h / 2, h * 0.27);
}

function anchor(g: Graphics, w: number, h: number) {
  if (w > h * 2) return beam(g, w, h);
  const [x, y, r] = [w / 2, h / 2, Math.max(20, Math.min(w, h) * 0.6)];
  g.circle(x, y, r).fill(gradient(0xffffff, 0xb4c3de, 0x6d7fa8)).stroke({ color: INK, width: 3.5 });
  g.circle(x, y, r * 0.62).stroke({ color: INK, width: 11 }).circle(x, y, r * 0.62).stroke({ color: HOOKABLE, width: 6 });
  g.beginPath().arc(x, y, r * 0.62, 3.5, 4.7).stroke({ color: WHITE, width: 2.4, cap: 'round' });
}

function weight(g: Graphics, w: number, h: number) {
  const r = Math.min(w, h) * 0.42;
  g.roundRect(0, 0, w, h, r).fill(gradient(0x7c8cb8, 0x4a5688, 0x2d3563));
  g.rect(2, h * 0.4, w - 4, h * 0.24).fill(HOOKABLE);
  for (let x = 6; x < w - 10; x += 16) {
    g.poly([x, h * 0.64, x + 7, h * 0.4, x + 14, h * 0.4, x + 7, h * 0.64]).fill(INK);
  }
  g.roundRect(0, 0, w, h, r).stroke({ color: INK, width: 3.5, alignment: 1 });
  g.ellipse(w * 0.32, h * 0.2, w * 0.13, h * 0.07).fill({ color: WHITE, alpha: 0.75 });
  hookRing(g, w / 2, -6, 8);
}

function net(g: Graphics, w: number, h: number) {
  g.roundRect(0, 0, w, h, 6).fill(0xf4f8ff);
  for (let y = 22; y + 26 <= h; y += 34) g.poly([0, y + 9, w, y, w, y + 17, 0, y + 26]).fill(0xff4f6e);
  g.roundRect(0, 0, w, h, 6).stroke({ color: INK, width: 3, alignment: 1 });
  g.roundRect(0, 0, w, 16, 7).fill(HOOKABLE).stroke({ color: INK, width: 3, alignment: 1 });
}

/** Launch pads are electric lime-green everywhere, distinct from pink bumpers and pastel foam. */
const SPRING_PAD: Vinyl = { light: 0xb6ff5c, main: 0x39d944, dark: 0x169939, edge: 0x0d5422 };
/** Conveyor belt chevron spacing in pixels. */
const BELT_STEP = 24;

/** Static metallic/rubber housing of a conveyor belt. Animated chevrons are drawn on `tread`. */
function beltTrack(g: Graphics, w: number, h: number) {
  const r = Math.min(10, h / 2);
  g.roundRect(0, 0, w, h, r).fill(gradient(0x556078, 0x343d52, 0x202636));
  g.roundRect(4, 4, Math.max(2, w - 8), Math.max(2, h - 8), Math.max(2, r - 3)).fill(0x1b202e);
  g.roundRect(8, 2.5, Math.max(0, w - 16), 2.5, 1.25).fill({ color: WHITE, alpha: 0.35 });
  const rollerR = Math.min(7, Math.max(3, h * 0.26));
  if (w >= h * 1.5) {
    for (const cx of [h / 2, w - h / 2]) {
      g.circle(cx, h / 2, rollerR).fill(0x8e9bb5).stroke({ color: INK, width: 2 });
      g.circle(cx, h / 2, rollerR * 0.35).fill(0x283044);
    }
  }
  g.roundRect(0, 0, w, h, r).stroke({ color: INK, width: 3.5, alignment: 1 });
}

/** Animated scrolling chevrons showing the conveyor belt's direction and speed. */
function beltTread(g: Graphics, w: number, h: number, speed: number, time: number) {
  g.clear();
  if (!speed) return;
  const dir = Math.sign(speed);
  const pad = Math.min(w * 0.25, Math.max(10, h * 0.65));
  const inner = w - pad * 2;
  if (inner <= 4) return;
  const halfH = Math.min(7, Math.max(3, h * 0.26));
  const back = Math.min(6, halfH);
  const cy = h / 2;
  const phase = ((time * speed) % BELT_STEP + BELT_STEP) % BELT_STEP;
  let drew = false;
  for (let x = pad + phase - BELT_STEP; x <= w - pad + BELT_STEP; x += BELT_STEP) {
    const tipX = x + dir * back * 0.5;
    const tailX = x - dir * back * 0.5;
    if (Math.min(tipX, tailX) < pad - 1 || Math.max(tipX, tailX) > w - pad + 1) continue;
    g.moveTo(tailX, cy - halfH).lineTo(tipX, cy).lineTo(tailX, cy + halfH);
    drew = true;
  }
  if (drew) g.stroke({ color: HOOKABLE, width: 3, cap: 'round', join: 'round' });
}

/** Directional launch pad: bright lime-green plate with coiled spring accent and bold chevrons facing `springDir`. */
function springPad(g: Graphics, w: number, h: number, rawDir?: Vec2) {
  const r = Math.min(ROUND, Math.min(w, h) * 0.4);
  const len = rawDir ? Math.hypot(rawDir.x, rawDir.y) : 0;
  const dx = len > 1e-6 ? rawDir!.x / len : 0;
  const dy = len > 1e-6 ? rawDir!.y / len : -1;
  const px = -dy;
  const py = dx;

  g.roundRect(0, 0, w, h, r).fill(gradient(SPRING_PAD.light, SPRING_PAD.main, SPRING_PAD.main, SPRING_PAD.dark));
  // Subtle coiled spring zigzag bar along the rear half of the pad.
  const thin = Math.min(w, h);
  const span = Math.min(w, h) * 0.32;
  const count = Math.max(1, Math.round(Math.max(w, h) / (TILE * 2.5)));
  const alongX = w >= h;
  const arm = Math.min(9, thin * 0.28);
  const back = Math.min(6, thin * 0.2);
  const drawChevron = (cx: number, cy: number, shift: number) => {
    const tx = cx + dx * shift;
    const ty = cy + dy * shift;
    g.moveTo(tx - dx * back - px * arm, ty - dy * back - py * arm)
      .lineTo(tx, ty)
      .lineTo(tx - dx * back + px * arm, ty - dy * back + py * arm);
  };
  for (let i = 0; i < count; i++) {
    const cx = alongX ? w * (i + 0.5) / count : w / 2;
    const cy = alongX ? h / 2 : h * (i + 0.5) / count;
    // Double chevron stays strictly inside the pad.
    drawChevron(cx, cy, span * 0.45);
    drawChevron(cx, cy, -span * 0.15);
  }
  g.stroke({ color: WHITE, width: thin < TILE * 1.5 ? 3.5 : 4.5, cap: 'round', join: 'round' });
  g.roundRect(0, 0, w, h, r).stroke({ color: SPRING_PAD.edge, width: 4, alignment: 1 });
}

function drawSolid(g: Graphics, boxes: readonly Box[], { solid: look, solidSkin, moss }: TileLook, size: Size, court = false): void {
  switch (solidSkin) {
    case 'vinyl': return vinyl(g, boxes, look, size, court);
    case 'stone': return stone(g, boxes, look, size, court, moss);
    case 'wood': return wood(g, boxes, look, size, court);
    case 'ice': return ice(g, boxes, look, size, court);
    case 'metal': return metal(g, boxes, look, size, court);
    case 'basalt': return basalt(g, boxes, look, size, court);
    case 'marble': return marble(g, boxes, look, size, court);
    case 'turf': return turf(g, boxes, look, size, court);
    default: solidSkin satisfies never;
  }
}

/** What the drawing of a load takes from the blocks around it, and all of that as text. */
interface Held { hung: Hung; open: readonly boolean[]; key: string }

function heldBy(block: Block, blocks: readonly Block[], look: ArenaLook): Held {
  const hung = hungBy(block, blocks);
  const open = isLoad(block) && lookAt(look, block).loadSkin === 'bell' ? openSides(block, blocks) : [];
  return { hung, open, key: [hung.left, hung.right, hung.ties, hung.straps, open].join() };
}

function paint(g: Graphics, block: Block, look: ArenaLook, blocks: readonly Block[], size: Size, held?: Held): void {
  const { width: w, height: h } = block;
  if (held && isLoad(block)) {
    const { skin, colors: [, main], split } = madeOf(block, look);
    if (skin === 'bell') bell(g, block, blocks, held.open, main);
    else timber(g, w, h, held.hung, main, block.tough);
    if (block.cracked) g.poly([w * 0.4, 0, w * 0.6, 0, w * 0.5, h * 0.5, w * 0.62, h, w * 0.44, h, w * 0.36, h * 0.5]).fill(split).stroke({ color: INK, width: 2.5, join: 'round' });
    return;
  }
  switch (block.kind) {
    case 'solid': return drawSolid(g, [{ x: 0, y: 0, width: w, height: h }], lookAt(look, block), size);
    case 'anchor': return anchor(g, w, h);
    case 'bumper': return bumper(g, w, h);
    case 'raft': return raft(g, w, h, look.raft);
    case 'weight': return weight(g, w, h);
    case 'net': return net(g, w, h);
    case 'belt': return beltTrack(g, w, h);
    case 'spring': return springPad(g, w, h, block.springDir);
    // Floors draws these.
    case 'brittle': return;
    default: block.kind satisfies never;
  }
}

interface View {
  root: Container; art: Graphics; squash: Spring; key: string;
  /** Loads: seconds it has been creaking. */
  creaking: number;
  /** Conveyor belts: animated chevron overlay redrawn as the belt scrolls. */
  tread?: Graphics;
}

export class Blocks {
  readonly view = new Container({ sortableChildren: true });
  private readonly ropes = this.view.addChild(new Graphics({ zIndex: -1 }));
  /** Where broken floor is about to be back. */
  private readonly ghosts = this.view.addChild(new Graphics({ zIndex: 3 }));
  private readonly views = new Map<number, View>();
  private readonly held = new Map<number, Held>();
  /** Of everything that hangs or holds: whether it was broken or falling. */
  private readonly states = new Map<number, number>();
  private readonly spot = { x: 0, y: 0 };

  private readonly floors: Floors;
  private readonly bamboo: Bamboo;
  private time = 0;

  constructor(round: Round, private readonly look: ArenaLook) {
    const canes = new Set(round.blocks.filter(block => isBamboo(block, look)));
    this.floors = new Floors(round.blocks.filter(block => !canes.has(block) && !isLoad(block)), look, round.size.width);
    this.bamboo = new Bamboo(round.blocks, round.size.width, canes);
    const solids = new Graphics({ zIndex: 1 });
    const fixed = new Map<TileLook, Block[]>();
    for (const block of round.blocks.filter(isFixed)) {
      const here = lookAt(look, block);
      fixed.set(here, [...fixed.get(here) ?? [], block]);
    }
    for (const [here, blocks] of fixed) drawSolid(solids, blocks, here, round.size, round.setup.event === 'volley');
    this.view.addChild(this.floors.view, this.bamboo.view, solids);
  }

  bounce(id: number, strength: number): void {
    this.views.get(id)?.squash.kick(6 + Math.min(8, strength / 120));
  }

  /** For whatever is left of a piece of bamboo. Undefined for anything else. */
  upright(id: number): boolean | undefined {
    return this.bamboo.upright(id);
  }

  update(round: Round, history: History, alpha: number, dt: number): void {
    const { ropes, spot } = this;
    ropes.clear();
    this.floors.update(history, alpha, dt);
    this.bamboo.update(history, alpha, dt, round.tick);
    this.time += dt;
    const stirred = this.stirred(round.blocks);
    for (const block of round.blocks) {
      const { load } = block;
      if (block.kind === 'brittle' && !isLoad(block) || isFixed(block)) continue;
      let view = this.views.get(block.id);
      let held: Held | undefined;
      if (load !== undefined) {
        if (block.broken) {
          if (view) view.root.visible = false;
          continue;
        }
        held = this.held.get(block.id);
        if (!held || stirred.has(load)) this.held.set(block.id, held = heldBy(block, round.blocks, this.look));
      }
      const key = block.kind + block.width + 'x' + block.height
        + (block.springDir ? `@${block.springDir.x.toFixed(2)},${block.springDir.y.toFixed(2)}` : '')
        + (held ? (block.cracked ? 'c' : '') + (block.tough ? 't' : '') + held.key : '');
      if (!view || view.key !== key) {
        if (view) teardown(view.root);
        view = this.create(block, round, key, held);
        this.views.set(block.id, view);
      }
      history.at('b' + block.id, block, alpha, spot);
      view.root.position.set(spot.x + block.width / 2, spot.y + block.height / 2);
      if (block.drift) view.root.alpha = driftFade(block, spot.x, round.size.width);
      if (block.kind === 'belt' && view.tread) {
        beltTread(view.tread, block.width, block.height, block.beltSpeed ?? BELT.speed, (round.tick + alpha) * DT);
      }
      if (block.kind === 'bumper' || block.kind === 'spring') {
        const s = view.squash.advance(dt);
        const thin = Math.min(block.width, block.height);
        // Long bumpers and springs bulge by pixels, not by proportion.
        view.root.scale.set(1 + s * 0.42 * thin / block.width, 1 + s * 0.42 * thin / block.height);
      }
      if (block.pivot) this.rope(block.pivot, spot, block, view);
      if (load !== undefined) this.hang(block, view, round.tick, dt);
    }
    this.grow(round, history, alpha);
  }

  /** Loads that something broke off, came back to or fell with since the last frame, or off a stem of theirs. Only those can look different. */
  private stirred(blocks: readonly Block[]): Set<number> {
    const stirred = new Set<number>();
    for (const { id, load, stem, broken, falling } of blocks) {
      if (load === undefined && stem === undefined) continue;
      const state = broken ? 1 : falling ? 2 : 0;
      if (this.states.get(id) === state) continue;
      this.states.set(id, state);
      if (load !== undefined) stirred.add(load);
      if (stem !== undefined) stirred.add(stem);
    }
    return stirred;
  }

  /** An outline that fills up until the floor is solid again. Nothing to stand on yet. */
  private grow({ blocks, size, tick }: Round, history: History, alpha: number): void {
    const { ghosts, spot } = this;
    ghosts.clear();
    for (const block of blocks) {
      if (block.growAt === undefined) continue;
      history.at('b' + block.id, block, alpha, spot);
      const shown = driftFade(block, spot.x, size.width);
      const done = clamp01(1 - (block.growAt - tick - alpha) / REGROW_TICKS);
      const { width: w, height: h } = block;
      ghosts.roundRect(spot.x + 2, spot.y + 2, w - 4, h - 4, 6).stroke({ color: WHITE, width: 2.5, alpha: 0.75 * shown, alignment: 1 });
      ghosts.rect(spot.x + 5, spot.y + 5 + (h - 10) * (1 - done), w - 10, (h - 10) * done).fill({ color: WHITE, alpha: 0.35 * shown });
    }
  }

  /** Trembles more and more while it creaks, and sags a little into what is left. */
  private hang({ creaksUntil = 0, falling, id }: Block, view: View, tick: number, dt: number): void {
    const { root } = view;
    root.visible = true;
    if (falling || creaksUntil <= tick) {
      view.creaking = 0;
      root.rotation = 0;
      return;
    }
    view.creaking += dt;
    const wild = 1.2 + Math.min(1, view.creaking * 1.6) * 3;
    root.x += Math.sin(this.time * 63 + id) * wild;
    root.y += 2 + Math.sin(this.time * 49 + id * 1.7) * wild * 0.5;
    root.rotation = Math.sin(this.time * 41 + id) * 0.0035 * wild;
  }

  private create(block: Block, round: Round, key: string, held?: Held): View {
    // In front of the floats tied to it.
    const root = this.view.addChild(new Container({ zIndex: 1 + block.y / round.size.height }));
    const art = root.addChild(new Graphics());
    art.position.set(-block.width / 2, -block.height / 2);
    paint(art, block, this.look, round.blocks, round.size, held);
    if (held) lash(art, block.height, held.hung);
    const tread = block.kind === 'belt' ? root.addChild(new Graphics()) : undefined;
    if (tread) tread.position.set(-block.width / 2, -block.height / 2);
    return { root, art, squash: new Spring(520, 13), key, creaking: this.views.get(block.id)?.creaking ?? 0, tread };
  }

  private rope(pivot: Vec2, at: Vec2, block: Block, view: View): void {
    const g = this.ropes;
    const [x, y] = [at.x + block.width / 2, at.y + block.height / 2];
    const angle = Math.atan2(x - pivot.x, y - pivot.y);
    view.root.rotation = -angle;
    g.moveTo(pivot.x, pivot.y).lineTo(x, y).stroke({ color: INK, width: 8 });
    g.moveTo(pivot.x, pivot.y).lineTo(x, y).stroke({ color: mix(HOOKABLE, 0xff8a3d, 0.5), width: 4 });
    g.circle(pivot.x, pivot.y, 7).fill(0xa9b8d4).stroke({ color: INK, width: 3 });
  }
}
