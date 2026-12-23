import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics, GraphicsContext } from 'pixi.js';
import type { Seat } from '../sim/types';
import type { Body } from './characters';
import { createFace } from './face';
import { INK, mix, WHITE, type SeatLook } from './style';
import { teardown } from './teardown';

const GRAVITY = 1700;
/** Seconds. They are gone by then even where there is no water. */
const LONGEST = 1.6;
/** The cut runs a little uphill, between the eyes and the mouth. */
const TILT = -0.28;

/** Sharp at both ends, white hot in the middle. */
const lens = (long: number, wide: number) => new GraphicsContext().moveTo(-long, 0).quadraticCurveTo(0, -wide, long, 0).quadraticCurveTo(0, wide, -long, 0).fill(WHITE);
const [glow, core] = [lens(230, 40), lens(190, 20)];
const SLASH = 0.17;

interface Half { view: Container; seat: Seat; vx: number; vy: number; spin: number; age: number }
/** `floor` is where the feet were. */
interface Flat { view: Container; seat: Seat; floor: number; age: number }
/** Seconds a flattened gummy sticks to the floor, and how long after that it takes to flutter off. */
const STUCK = 0.55;
const FLUTTER = 0.75;
const FEET = 14;

/** A sliced gummy: the half with the eyes and the half with the mouth hop apart and plop into the water. */
export class Halves {
  readonly view = new Container();
  private live: Half[] = [];
  private flats: Flat[] = [];
  private slashes: { view: Container; age: number }[] = [];

  /** The flash of the cut itself. */
  slash(at: Vec2, angle: number, color: number, glare: number): void {
    const view = this.view.addChild(new Container());
    view.position.set(at.x, at.y);
    view.rotation = angle;
    view.alpha = glare;
    view.addChild(new Graphics(glow), new Graphics(core)).tint = color;
    this.slashes.push({ view, age: 0 });
  }

  /** `way` is where the slice was going: -1 or 1. */
  add(seat: Seat, look: SeatLook, art: Body, at: Vec2, way: number): void {
    for (const upper of [true, false]) {
      const view = this.view.addChild(new Container());
      view.position.set(at.x, at.y - 6);
      const side = new Graphics().rect(-90, upper ? -90 : 0, 180, 90).fill(WHITE);
      side.rotation = TILT;
      const jelly = view.addChild(new Container());
      const face = createFace();
      face.show('terrified', false);
      face.view.scale.set(1.42, 1.28);
      face.view.y = -2.5;
      const feet = [-8.5, 8.5].map(x => {
        const foot = new Graphics(art.foot);
        foot.position.set(x, 14);
        return foot;
      });
      const piece = (context: Body['context'], { x, y } = { x: 0, y: 0 }) => {
        const g = new Graphics(context);
        g.position.set(x, y);
        return g;
      };
      jelly.addChild(
        ...art.dangles.map(d => piece(d.halo, d)), piece(art.halo), ...art.dangles.map(d => piece(d.context, d)), ...feet, piece(art.context), face.view,
      );
      jelly.mask = view.addChild(side);
      // The inside is paler, like any jelly.
      const inside = view.addChild(new Graphics());
      for (const [color, width] of [[INK, 9], [mix(look.color, WHITE, 0.6), 5]]) inside.moveTo(-17, 0).lineTo(17, 0).stroke({ color, width, cap: 'round' });
      inside.rotation = TILT;
      this.live.push({ view, seat, vx: (upper ? 1 : -0.7) * way * 210, vy: upper ? -560 : -330, spin: (upper ? 1 : -1) * way * 5, age: 0 });
    }
  }

  /** Squashed by something heavy: flat as a pancake, then off the floor like a sheet of paper. */
  flatten(seat: Seat, art: Body, { x, y }: Vec2): void {
    const view = this.view.addChild(new Container());
    const face = createFace();
    face.show('dizzy', false);
    face.view.scale.set(1.42, 1.28);
    face.view.y = -2.5;
    const piece = (context: Body['context'], at = { x: 0, y: 0 }) => {
      const g = new Graphics(context);
      g.position.set(at.x, at.y);
      return g;
    };
    view.addChild(...art.dangles.map(d => piece(d.halo, d)), piece(art.halo), ...art.dangles.map(d => piece(d.context, d)), piece(art.context), face.view);
    view.pivot.y = FEET;
    view.position.set(x, y + FEET);
    this.flats.push({ view, seat, floor: y + FEET, age: 0 });
  }

  /** While somebody is in pieces they aren't sitting on their duck yet. */
  has(seat: Seat): boolean {
    return this.live.some(half => half.seat === seat) || this.flats.some(flat => flat.seat === seat);
  }

  /** `plop` is told where one falls in. */
  advance(dt: number, water: number | undefined, plop: (x: number) => void): void {
    this.slashes = this.slashes.filter(slash => {
      const left = 1 - (slash.age += dt) / SLASH;
      if (left <= 0) teardown(slash.view);
      else slash.view.scale.set(1.25 - 0.25 * left, left);
      return left > 0;
    });
    this.flats = this.flats.filter(flat => {
      const { view } = flat;
      flat.age += dt;
      const loose = flat.age - STUCK;
      // Squashed in an instant, with a wobble in the pancake.
      const wobble = Math.max(0, 1 - flat.age / STUCK) * Math.sin(flat.age * 46) * 0.22;
      view.scale.set(2.3 + wobble, 0.3 - wobble * 0.25);
      if (loose <= 0) return true;
      if (loose >= FLUTTER) {
        if (water !== undefined) plop(view.x);
        teardown(view);
        return false;
      }
      // Peels off, then swings down to the water.
      const t = loose / FLUTTER;
      const end = water ?? flat.floor + 260;
      view.y = flat.floor - Math.sin(Math.min(1, t * 2.4) * Math.PI) * 40 + (end - flat.floor) * t * t;
      view.rotation = Math.sin(t * 9) * 0.55;
      return true;
    });
    this.live = this.live.filter(half => {
      const { view } = half;
      half.age += dt;
      half.vy += GRAVITY * dt;
      view.x += half.vx * dt;
      view.y += half.vy * dt;
      view.rotation += half.spin * dt;
      const wobble = 0.12 * Math.sin(half.age * 30);
      view.scale.set(1.2 + wobble, 1.2 - wobble);
      const wet = water !== undefined && view.y > water;
      if (!wet && half.age < LONGEST) return true;
      if (wet) plop(view.x);
      teardown(view);
      return false;
    });
  }
}
