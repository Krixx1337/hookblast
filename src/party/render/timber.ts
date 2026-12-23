import { Graphics } from 'pixi.js';
import { TILE } from '../sim/tuning';
import { HEIGHT, type Block, type Round } from '../sim/types';
import type { Vinyl } from './arenas/look';
import type { Particles } from './particles';
import { INK, mix, WHITE } from './style';

/** Logs tied into one heavy thing. Brown on purpose: no bamboo and no stone is. */
export const WOOD: Vinyl = { light: 0xe0a46a, main: 0xb06f3c, dark: 0x74421f, edge: 0x351a10 };
const DANGER = 0xff3d2e;

const beside = (a: Block, b: Block) => a.load === b.load && Math.abs(a.y - b.y) < 1.5 && Math.abs(a.x + a.width - b.x) < 1.5;

/** Which ends of a load are its own, and where its stems are tied on, from its left edge. */
export interface Hung { left: boolean; right: boolean; ties: number[] }

export function hungBy(block: Block, blocks: readonly Block[]): Hung {
  const touching = (stem: Block) => Math.abs(stem.y - block.y - block.height) < 1.5 || Math.abs(stem.y + stem.height - block.y) < 1.5;
  return {
    left: !blocks.some(other => !other.broken && beside(other, block)), right: !blocks.some(other => !other.broken && beside(block, other)),
    ties: blocks.filter(({ stem, broken }) => stem !== undefined && stem === block.load && !broken).filter(touching)
      .map(({ x, width }) => x + width / 2 - block.x).filter(x => x > 0 && x < block.width),
  };
}

/** Logs from end to end, with cut faces where it ends and rope around them. */
export function timber(g: Graphics, w: number, h: number, { left, right }: Hung): void {
  const count = Math.max(1, Math.round(h / TILE));
  const tall = h / count;
  for (let i = 0; i < count; i++) {
    const y = i * tall;
    g.rect(0, y, w, tall).fill(WOOD.main).rect(0, y + tall * 0.62, w, tall * 0.38).fill(WOOD.dark).rect(0, y + tall * 0.12, w, tall * 0.17).fill(WOOD.light);
    // Bark.
    for (let x = 20 + (i % 2) * 17; x < w - 22; x += 43) g.moveTo(x, y + tall * 0.5).lineTo(x + 19, y + tall * 0.5);
    g.stroke({ color: WOOD.edge, width: 2.4, alpha: 0.5, cap: 'round' });
    if (i) g.moveTo(0, y).lineTo(w, y).stroke({ color: WOOD.edge, width: 3 });
  }
  g.moveTo(0, 0).lineTo(w, 0).moveTo(0, h).lineTo(w, h).stroke({ color: WOOD.edge, width: 4, cap: 'round' });
  for (const [own, x] of [[left, 0], [right, w]] as const) {
    if (!own) continue;
    for (let i = 0; i < count; i++) {
      const y = (i + 0.5) * tall;
      const inside = x ? x - 6 : 6;
      g.ellipse(inside, y, 7, tall / 2 - 1).fill(0xffdca6).stroke({ color: WOOD.edge, width: 3 });
      g.ellipse(inside, y, 3, tall / 4).stroke({ color: WOOD.dark, width: 2 });
    }
  }
  const straps = Math.max(1, Math.round(w / 150));
  for (let i = 0; i < straps; i++) strap(g, w * (i + 0.5) / straps, h);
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

const firm = ({ kind, broken }: Block) => !broken && kind !== 'anchor' && kind !== 'weight';

/** How far a load can drop before it hits something. It takes its own stems along. */
export function dropOf(load: number, blocks: readonly Block[], water = HEIGHT): number {
  let least = Infinity;
  for (const part of blocks) {
    if (part.load !== load || part.broken) continue;
    least = Math.min(least, Math.max(0, water - part.y - part.height));
    for (const other of blocks) {
      if (!firm(other) || other.load === load || other.stem === load) continue;
      if (other.x >= part.x + part.width - 1 || other.x + other.width <= part.x + 1 || other.y < part.y + part.height - 2) continue;
      least = Math.min(least, other.y - part.y - part.height);
    }
  }
  return least === Infinity ? 0 : Math.max(0, least);
}

/** Red stripes down to where it will land, thicker as time runs out. Stripes and arrows, so it reads without the colour. */
export class DangerZones {
  readonly view = new Graphics();
  private drawn = false;

  update(round: Round, time: number, dt: number, sparks: Particles): void {
    const g = this.view;
    if (this.drawn) g.clear();
    this.drawn = false;
    const { blocks, tick } = round;
    for (const block of blocks) {
      const { load, creaksUntil, falling } = block;
      if (load === undefined || block.broken || !falling && !(creaksUntil !== undefined && creaksUntil > tick)) continue;
      const drop = dropOf(load, blocks, round.water);
      this.drawn = true;
      const { x, width: w } = block;
      const from = block.y + block.height;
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
      sparks.add({
        look: chip ? 'shard' : 'puff', x: x + Math.random() * w, y: from + 2, vx: Math.random() * 90 - 45, vy: 30, gravity: chip ? 900 : 220,
        life: chip ? 0.6 : 0.5, size: chip ? 15 : 15, end: chip ? 8 : 5, color: chip ? WOOD.light : mix(WOOD.light, WHITE, 0.55), alpha: 0.9, angle: Math.random() * 6, spin: 6,
      });
    }
  }
}

