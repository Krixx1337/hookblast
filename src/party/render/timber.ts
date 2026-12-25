import { Graphics } from 'pixi.js';
import { dropOf } from '../sim/queries';
import { TILE } from '../sim/tuning';
import type { Block, Round } from '../sim/types';
import type { ArenaLook, Vinyl } from './arenas/look';
import { chipsOf } from './materials';
import type { Particles } from './particles';
import { INK, mix, WHITE } from './style';

const DANGER = 0xff3d2e;

const beside = (a: Block, b: Block) => a.load === b.load && Math.abs(a.y - b.y) < 1.5 && Math.abs(a.x + a.width - b.x) < 1.5;

/** Which ends of a load are its own, and where its stems are tied on, from its left edge. */
export interface Hung { left: boolean; right: boolean; ties: number[]; straps: number }

export function hungBy(block: Block, blocks: readonly Block[]): Hung {
  const touching = (stem: Block) => Math.abs(stem.y - block.y - block.height) < 1.5 || Math.abs(stem.y + stem.height - block.y) < 1.5;
  return {
    // Tile by tile, one in four gets a rope.
    straps: block.width > TILE * 1.5 ? Math.max(1, Math.round(block.width / 150)) : Number(Math.round(block.x / TILE) % 4 === 2),
    left: !blocks.some(other => !other.broken && beside(other, block)), right: !blocks.some(other => !other.broken && beside(block, other)),
    ties: blocks.filter(({ stem, broken }) => stem !== undefined && stem === block.load && !broken).filter(touching)
      .map(({ x, width }) => x + width / 2 - block.x).filter(x => x > 0 && x < block.width),
  };
}

/** Logs from end to end, with cut faces where it ends and rope around them. Tough ones have an iron hoop on every tile as well. */
export function timber(g: Graphics, w: number, h: number, { left, right, straps }: Hung, look: Vinyl, tough = false): void {
  const count = Math.max(1, Math.round(h / TILE));
  const tall = h / count;
  for (let i = 0; i < count; i++) {
    const y = i * tall;
    g.rect(0, y, w, tall).fill(look.main).rect(0, y + tall * 0.62, w, tall * 0.38).fill(look.dark).rect(0, y + tall * 0.12, w, tall * 0.17).fill(look.light);
    // Bark.
    for (let x = w < 60 ? 6 : 20 + (i % 2) * 17; x < w - 18; x += 43) g.moveTo(x, y + tall * 0.5).lineTo(x + 19, y + tall * 0.5);
    g.stroke({ color: look.edge, width: 2.4, alpha: 0.5, cap: 'round' });
    if (i) g.moveTo(0, y).lineTo(w, y).stroke({ color: look.edge, width: 3 });
  }
  g.moveTo(0, 0).lineTo(w, 0).moveTo(0, h).lineTo(w, h).stroke({ color: look.edge, width: 4, cap: 'round' });
  for (const [own, x] of [[left, 0], [right, w]] as const) {
    if (!own) continue;
    for (let i = 0; i < count; i++) {
      const y = (i + 0.5) * tall;
      const inside = x ? x - 6 : 6;
      g.ellipse(inside, y, 7, tall / 2 - 1).fill(0xffdca6).stroke({ color: look.edge, width: 3 });
      g.ellipse(inside, y, 3, tall / 4).stroke({ color: look.dark, width: 2 });
    }
  }
  if (tough) for (let x = TILE / 2; x < w; x += TILE) hoop(g, x, h);
  for (let i = 0; i < straps; i++) strap(g, w * (i + 0.5) / straps, h);
}

function hoop(g: Graphics, x: number, h: number): void {
  g.rect(x - 5, 0, 10, h).fill(0x2a2f3d).rect(x - 3, 2, 6, h - 4).fill(0x8b97ab).rect(x - 3, 2, 2, h - 4).fill(0xd3dbe8);
}

function strap(g: Graphics, x: number, h: number): void {
  g.roundRect(x - 6, -3, 12, h + 6, 4).fill(0xf0b24a).stroke({ color: INK, width: 2.6 });
  for (let y = 3; y < h; y += 7) g.moveTo(x - 4, y + 4).lineTo(x + 4, y);
  g.stroke({ color: 0x9a5a1c, width: 2, cap: 'round' });
}

/** A crossed lashing wherever a stem still carries it. */
export function lash(g: Graphics, h: number, { ties }: Hung): void {
  for (const x of ties) {
    for (const [color, width] of [[INK, 10], [0xf0b24a, 5.5]]) {
      g.moveTo(x - 17, -1).lineTo(x + 17, h + 1).moveTo(x + 17, -1).lineTo(x - 17, h + 1).stroke({ color, width, cap: 'round' });
    }
    g.circle(x, h / 2, 6).fill(0xffd98a).stroke({ color: INK, width: 2.6 });
  }
}

export interface Span { x: number; width: number; y: number; load: number; falling: boolean }

/** The undersides of everything about to fall or falling, with tiles side by side joined into one. */
export function undersides({ blocks, tick }: Pick<Round, 'blocks' | 'tick'>): Span[] {
  const loose = blocks.filter(({ broken, load, falling, creaksUntil = -Infinity }) => !broken && load !== undefined && (falling || creaksUntil > tick));
  const spans: Span[] = [];
  for (const { x, y, width, height, load, falling = false } of loose.sort((a, b) => a.y + a.height - b.y - b.height || a.x - b.x)) {
    const under = y + height;
    // Only where nothing of it hangs lower.
    const lower = loose.filter(other => Math.abs(other.y - under) < 1.5 && other.x < x + width && other.x + other.width > x).sort((a, b) => a.x - b.x);
    let from = x;
    for (const until of [...lower, undefined]) {
      const end = until ? until.x : x + width;
      const last = spans.at(-1);
      if (end - from > 1.5) {
        if (last && Math.abs(last.y - under) < 1.5 && Math.abs(last.x + last.width - from) < 1.5) last.width += end - from;
        else spans.push({ x: from, width: end - from, y: under, load: load!, falling });
      }
      if (until) from = until.x + until.width;
    }
  }
  return spans;
}

/** Red stripes down to where it will land, thicker as time runs out. Stripes and arrows, so it reads without the colour. */
export class DangerZones {
  readonly view = new Graphics();
  private drawn = false;

  constructor(private readonly look: ArenaLook) {}

  update(round: Round, time: number, dt: number, sparks: Particles): void {
    const g = this.view;
    if (this.drawn) g.clear();
    this.drawn = false;
    for (const { x, width: w, y: from, load, falling } of undersides(round)) {
      const drop = dropOf(round, load)?.fall ?? 0;
      this.drawn = true;
      const pulse = 0.5 + 0.5 * Math.sin(time * 22);
      if (drop > 4) {
        g.rect(x, from, w, drop).fill({ color: DANGER, alpha: 0.26 + 0.16 * pulse });
        for (const side of [x + 2, x + w - 2]) for (let y = from + 6; y < from + drop - 12; y += 26) g.moveTo(side, y).lineTo(side, Math.min(y + 14, from + drop - 10));
        g.stroke({ color: WHITE, width: 4, alpha: 0.85, cap: 'round' });
        // Its shadow, flat on whatever it will hit.
        g.rect(x, from + drop - 9, w, 9).fill({ color: INK, alpha: 0.75 });
        for (let at = x; at < x + w - 6; at += 24) g.poly([at, from + drop, at + 12, from + drop - 9, Math.min(x + w, at + 22), from + drop - 9, at + 10, from + drop]);
        g.fill(pulse > 0.5 ? WHITE : DANGER);
        const arrows = Math.max(1, Math.floor(w / 90));
        for (let i = 0; i < arrows; i++) {
          const middle = x + w * (i + 0.5) / arrows;
          const y = from + (drop - 26) * ((time * 1.6 + i * 0.3) % 1);
          if (drop < 40) continue;
          for (const [color, width] of [[INK, 11], [WHITE, 5.5]]) g.moveTo(middle - 13, y).lineTo(middle, y + 13).lineTo(middle + 13, y).stroke({ color, width, cap: 'round', join: 'round' });
        }
      }
      if (falling || Math.random() > dt * Math.min(26, 5 + w / 16)) continue;
      const chip = Math.random() < 0.45;
      const { light } = chipsOf(this.look, { x, width: w });
      sparks.add({
        look: chip ? 'shard' : 'puff', x: x + Math.random() * w, y: from + 2, vx: Math.random() * 90 - 45, vy: 30, gravity: chip ? 900 : 220,
        life: chip ? 0.6 : 0.5, size: chip ? 15 : 15, end: chip ? 8 : 5, color: chip ? light : mix(light, WHITE, 0.55), alpha: 0.9, angle: Math.random() * 6, spin: 6,
      });
    }
  }
}

