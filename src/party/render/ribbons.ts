import type { Vec2 } from '@hookblast/physics';
import { Mesh, MeshGeometry, Texture } from 'pixi.js';
import { BODY } from './frame';
import { TELEPORT } from './history';
import { HEART, paceOf, type MotionPlan } from './motion';
import { mix, WHITE } from './style';

/** Steps it remembers, a good second. */
const MOST = 72;
/** Corners of the round joint at every point, and with those of the piece that leads on towards the body. */
const SIDES = 10;
const CORNERS = SIDES + 4;
/** It ends this much slower than it starts, so that it doesn't flicker. */
const SLACK = 0.85;
/** How much of the way to its new width it goes in a step. */
const GROW = 0.3;
/** Whoever is launched always leaves some, `least` of the full width, and all of it once they are this fast. */
const LAUNCHED = { from: 400, full: 1400, least: 0.5 };
/** Thinner than this is gone. */
const THINNEST = 0.6;
/** Where the middle of the drawn body is, upright and on average while it tumbles. */
const [UPRIGHT, TUMBLING] = [HEART, 0].map(y => 14 + (y - 14) * BODY);

/** Where somebody was at the end of a step. `cut` when it doesn't lead on from the step before. */
interface Point { x: number; y: number; width: number; color: number; cut: boolean }

/** The state of whoever leaves the trail. */
export interface Trailing { speed: number; launched: boolean; /** Off a hook, not by a hit. */ flung?: boolean; /** The colour of whoever sent them. */ sender: number }

const pale = (color: number) => mix(color, WHITE, 0.45);

/**
 * All colours that trails can have, side by side in one small texture, so that every part of a trail keeps the colour it
 * was left in. Trails are solid: where one crosses itself, nothing shows through twice.
 */
class Palette {
  readonly texture: Texture;

  constructor(private readonly colors: readonly number[]) {
    const canvas = document.createElement('canvas');
    canvas.width = this.colors.length * 4;
    canvas.height = 4;
    const c = canvas.getContext('2d')!;
    this.colors.forEach((color, i) => {
      c.fillStyle = '#' + color.toString(16).padStart(6, '0');
      c.fillRect(i * 4, 0, 4, 4);
    });
    this.texture = Texture.from(canvas);
  }

  /** How far across the texture this colour is. */
  at(color: number): number {
    return (Math.max(0, this.colors.indexOf(color)) + 0.5) / this.colors.length;
  }
}

const palettes = new Map<string, Palette>();

/**
 * There are only a few, and they stay for good: Pixi draws all large meshes with one shader, which breaks when the
 * texture it used last is destroyed.
 */
export function paletteOf(colors: readonly number[]): Palette {
  const all = [...new Set(colors.flatMap(color => [color, pale(color)]))].sort((a, b) => a - b);
  const key = all.join();
  const palette = palettes.get(key) ?? new Palette(all);
  palettes.set(key, palette);
  return palette;
}

/**
 * The trail of one player: thin and pale behind whoever is quick, broad and in the sender's colour behind whoever was hit.
 * Off a hook it is about half as broad.
 * Its parts age by steps, so freezes and slow motion hold it too.
 */
export class Ribbon {
  readonly view: Mesh<MeshGeometry>;
  /** A ring that goes on for good. */
  private readonly points: Point[] = Array.from({ length: MOST }, () => ({ x: 0, y: 0, width: 0, color: 0, cut: true }));
  private newest = 0;
  private quick = false;
  private drop = UPRIGHT;
  /** Whether there was a body to hang on to in the last step. */
  private attached = false;

  constructor(private readonly own: number, private readonly palette: Palette) {
    const piece = [...Array.from({ length: SIDES - 2 }, (_, i) => [0, i + 1, i + 2]).flat(), ...[0, 1, 2, 2, 1, 3].map(i => i + SIDES)];
    const indices = new Uint32Array((MOST + 1) * piece.length);
    for (let i = 0; i <= MOST; i++) indices.set(piece.map(corner => corner + i * CORNERS), i * piece.length);
    const size = (MOST + 1) * CORNERS * 2;
    this.view = new Mesh({ geometry: new MeshGeometry({ positions: new Float32Array(size), uvs: new Float32Array(size).fill(0.5), indices }), texture: palette.texture });
    this.view.visible = false;
  }

  /** Once per step. `aside` is how far next to it they are drawn. Without a `state` there is nobody to leave a trail. */
  observe({ x, y }: Readonly<Vec2>, aside: number, state: Trailing | undefined, { trail }: MotionPlan): void {
    const last = this.points[this.newest];
    const cut = !state || !this.attached || Math.abs(x + aside - last.x) + Math.abs(y + this.drop - last.y) >= TELEPORT;
    this.newest = (this.newest + 1) % MOST;
    const point = this.points[this.newest];
    this.attached = !!state;
    this.quick = !!state && state.speed > trail.from * (this.quick ? SLACK : 1);
    const wide = !state ? 0 : state.launched ? (state.flung ? trail.flung : trail.launched) * (LAUNCHED.least + (1 - LAUNCHED.least) * paceOf(state.speed, LAUNCHED)) : this.quick ? trail.width * (0.35 + 0.65 * paceOf(state.speed, trail)) : 0;
    const width = cut ? 0 : last.width + (wide - last.width) * GROW;
    // While it thins out it keeps its colour.
    point.color = state?.launched ? state.sender : this.quick ? pale(this.own) : last.color;
    point.width = wide || width > THINNEST ? width : 0;
    point.x = x + aside;
    this.drop += ((state?.launched ? TUMBLING : UPRIGHT) - this.drop) * GROW;
    point.y = y + this.drop;
    point.cut = cut;
  }

  /**
   * `at` is where the body is drawn, on its way from the step before to the last one. The ribbon starts there as a point,
   * and no part is wider than it is far from there: all of it stays behind the middle of the body.
   */
  draw(at: Readonly<Vec2>, alpha: number, { trail }: MotionPlan): void {
    const life = Math.min(MOST - 1, Math.max(1, trail.life * 60));
    const { points, newest, attached, view, view: { geometry } } = this;
    let [drawn, widest] = [0, 0];
    let [aheadX, aheadY, aheadWidth, joined] = [0, 0, 0, false];
    const [headX, headY] = [at.x, at.y + this.drop];
    if (attached) {
      const { color, cut } = points[newest];
      [aheadX, aheadY] = [headX, headY];
      this.place(drawn++, headX, headY, 0, color, headX, headY, 0);
      joined = !cut;
    }
    // The last step is still ahead of the body.
    for (let i = attached ? 1 : 0; i < life; i++) {
      const { x, y, width: full, color, cut } = points[(newest - i + MOST) % MOST];
      // Holds its width at first, then runs out to a point.
      const room = attached ? 2 * Math.hypot(x - headX, y - headY) : Infinity;
      const width = Math.min(room, full * (1 - Math.min(1, Math.max(0, i - 1 + alpha) / life) ** 1.5));
      this.place(drawn++, x, y, width, color, joined ? aheadX : x, joined ? aheadY : y, aheadWidth);
      widest = Math.max(widest, width);
      [aheadX, aheadY, aheadWidth, joined] = [x, y, width, !cut];
    }
    view.visible = widest > 0;
    if (!view.visible) return;
    // What is left of a longer one folds up into nothing.
    geometry.positions.fill(0, drawn * CORNERS * 2);
    geometry.getBuffer('aPosition').update();
    geometry.getBuffer('aUV').update();
  }

  /** A round joint, and the piece from there to the point ahead. */
  private place(index: number, x: number, y: number, width: number, color: number, aheadX: number, aheadY: number, aheadWidth: number): void {
    const { positions, uvs } = this.view.geometry;
    const from = index * CORNERS;
    const u = this.palette.at(color);
    for (let i = 0; i < CORNERS; i++) uvs[(from + i) * 2] = u;
    for (let i = 0; i < SIDES; i++) {
      const turn = i / SIDES * Math.PI * 2;
      positions[(from + i) * 2] = x + Math.cos(turn) * width / 2;
      positions[(from + i) * 2 + 1] = y + Math.sin(turn) * width / 2;
    }
    const away = Math.hypot(aheadX - x, aheadY - y) || 1;
    const [acrossX, acrossY] = [(y - aheadY) / away / 2, (aheadX - x) / away / 2];
    for (let i = 0; i < 4; i++) {
      const wide = (i % 2 ? -1 : 1) * (i < 2 ? width : aheadWidth);
      positions[(from + SIDES + i) * 2] = (i < 2 ? x : aheadX) + acrossX * wide;
      positions[(from + SIDES + i) * 2 + 1] = (i < 2 ? y : aheadY) + acrossY * wide;
    }
  }
}
