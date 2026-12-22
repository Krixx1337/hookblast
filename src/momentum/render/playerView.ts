import { Container, Graphics, GraphicsContext, Sprite, type Texture } from 'pixi.js';
import { PLAYER_TRAILS } from '@hookblast/momentum';
import type { PlayerState, Vec2 } from '@hookblast/momentum';
import { CREAM, CYAN, INK, PINK, WHITE, YELLOW } from '../palette';
import { weaponLook } from '../weapons';
import { SPRITE_SIZE, type SpriteName } from './atlas';
import { approach, clamp01, mix } from './color';

/** Drawn a little larger than the 28 px hitbox: near misses should feel lucky. */
const R = 18;
const TRAIL_POINTS = 36;
const TRAIL_SECONDS = 0.3;
/** Keeps the trail the same length on a 240 Hz screen. */
const TRAIL_SPACING = 1 / 100;

export type Mood = 'calm' | 'slam' | 'scared' | 'hurt' | 'happy';

interface TrailPoint { x: number; y: number; time: number; hot: boolean }

export interface PlayerFrame {
  readonly dt: number;
  readonly time: number;
  /** The live aim, fresher than the simulation's. */
  readonly aim: Readonly<Vec2>;
  /** 0..1, how close the collapse is. */
  readonly danger: number;
  readonly hasCore: boolean;
  /** Seconds of protection left. */
  readonly invulnerable: number;
  readonly lively: boolean;
}

export class PlayerView extends Container {
  private readonly glow: Sprite;
  private readonly stretch = new Container();
  private readonly upright = new Container();
  private readonly shape = new Graphics();
  private readonly shine = new Graphics();
  private readonly face = new Graphics();
  private readonly feet = [new Graphics(), new Graphics()];
  private readonly weapon = new Graphics();
  private readonly weaponShapes = new Map<string, GraphicsContext>();
  private readonly trail: TrailPoint[] = Array.from({ length: TRAIL_POINTS }, () => ({ x: 0, y: 0, time: -1, hot: false }));
  private trailHead = 0;
  private trailColors: readonly number[] = [];
  private color = 0x35e0ff;
  private hot = false;
  /** Positive is flat and wide, negative is tall and thin. */
  private squash = 0;
  private squashVelocity = 0;
  private heat = 0;
  private recoilLeft = 0;
  private weaponPop = 0;
  private stride = 0;
  private hurt = 0;
  private joy = 0;
  private readonly look: Vec2 = { x: 1, y: 0 };

  constructor(textures: Record<SpriteName, Texture>) {
    super();
    this.glow = new Sprite({ texture: textures.soft, anchor: 0.5, tint: CYAN, blendMode: 'add' });
    for (const foot of this.feet) foot.ellipse(0, 0, 8.5, 5.5).stroke({ width: 5, color: WHITE }).ellipse(0, 0, 8.5, 5.5).fill(INK);
    this.upright.addChild(...this.feet, this.shape, this.shine, this.face);
    this.stretch.addChild(this.upright);
    this.addChild(this.glow, this.stretch, this.weapon);
    this.paint();
  }

  setStyle(color: number, trail: number): void {
    this.color = color;
    this.trailColors = PLAYER_TRAILS[trail]?.colors ?? [];
    this.paint();
  }

  private paint(): void {
    const fill = this.hot ? mix(this.color, WHITE, 0.45) : this.color;
    this.shape.clear().circle(0, 0, R + 2.5).fill(this.hot ? CYAN : WHITE).circle(0, 0, R).fill(INK).circle(0, 0, R - 2.5).fill(fill);
    // Shade on the underside keeps him round.
    this.shape.moveTo(-R + 4, 4).arc(0, 0, R - 2.5, Math.PI * 0.92, Math.PI * 0.08, true).quadraticCurveTo(0, 14, -R + 4, 4).fill({ color: INK, alpha: 0.22 });
    this.shine.clear().ellipse(-6, -11, 5.5, 2.6).fill({ color: WHITE, alpha: 0.75 });
  }

  reset(): void {
    for (const point of this.trail) point.time = -1;
    this.squash = this.squashVelocity = this.heat = this.recoilLeft = this.weaponPop = this.hurt = this.joy = 0;
  }

  /** Kicks the squash spring: positive for landings, negative for jumps. */
  kick(amount: number): void {
    this.squash = Math.max(-0.38, Math.min(0.48, this.squash + amount));
    this.squashVelocity = 0;
  }

  /** Knocks the weapon back, 0..1, and squashes the player with it. */
  recoil(kick: number): void {
    this.recoilLeft = Math.max(this.recoilLeft, kick);
    if (kick > 0.2) this.kick(kick * 0.3);
  }

  showWeapon(): void { this.weaponPop = 1; }
  wince(): void { this.hurt = 0.7; }
  cheer(seconds: number): void { this.joy = seconds; }

  update(player: Readonly<PlayerState>, position: Readonly<Vec2>, frame: PlayerFrame): void {
    const { dt, time, aim, danger, hasCore, invulnerable, lively } = frame;
    this.visible = player.alive;
    if (!player.alive) {
      for (const point of this.trail) point.time = -1;
      return;
    }
    this.position.set(position.x, position.y);
    this.alpha = invulnerable > 0 && lively && Math.sin(time * 38) > 0.2 ? 0.45 : invulnerable > 0 ? 0.8 : 1;
    this.hurt = Math.max(0, this.hurt - dt);
    this.joy = Math.max(0, this.joy - dt);
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 240) {
      const step = Math.min(left, 1 / 240);
      this.squashVelocity += (-520 * this.squash - 24 * this.squashVelocity) * step;
      this.squash += this.squashVelocity * step;
    }
    const speed = Math.hypot(player.velocity.x, player.velocity.y);
    const pull = 1 + Math.min(0.42, Math.max(0, speed - 350) / 3800);
    const angle = Math.atan2(player.velocity.y, player.velocity.x);
    this.stretch.rotation = angle;
    this.stretch.scale.set(pull, 1 / pull);
    this.upright.rotation = -angle;
    this.upright.scale.set(1 + this.squash, 1 - this.squash);
    // Squash towards the feet rather than the middle.
    this.upright.y = player.grounded ? R * this.squash : 0;

    this.heat = approach(this.heat, player.slamming ? 1 : 0, 18, dt);
    this.glow.visible = this.heat > 0.02;
    this.glow.alpha = this.heat * 0.8;
    this.glow.scale.set((150 + (lively ? Math.sin(time * 24) * 8 : 0)) / SPRITE_SIZE);
    if (this.hot !== player.slamming) {
      this.hot = player.slamming;
      this.paint();
    }

    const size = Math.hypot(aim.x, aim.y) || 1;
    this.look.x = approach(this.look.x, aim.x / size, 30, dt);
    this.look.y = approach(this.look.y, aim.y / size, 30, dt);
    this.moveFeet(player, dt, time);
    const mood: Mood = this.hurt > 0 ? 'hurt' : danger > 0.45 ? 'scared' : player.slamming ? 'slam' : this.joy > 0 ? 'happy' : 'calm';
    this.drawFace(mood, time, danger, lively);
    this.holdWeapon(player, aim, size, dt, hasCore);
    this.leaveTrail(position, player.slamming, time);
  }

  private moveFeet(player: Readonly<PlayerState>, dt: number, time: number): void {
    const { velocity, grounded } = player;
    this.stride += velocity.x * dt * 0.062;
    this.feet.forEach((foot, index) => {
      const side = index ? 1 : -1;
      if (grounded) {
        const pace = Math.min(1, Math.abs(velocity.x) / 200);
        const step = this.stride + index * Math.PI;
        foot.position.set(side * 7 * (1 - pace * 0.5) + Math.sin(step) * 11 * pace, 16 - Math.max(0, Math.cos(step)) * 7 * pace);
        foot.rotation = -Math.max(0, Math.cos(step)) * 0.6 * pace * Math.sign(velocity.x);
      } else {
        // Dangle behind the motion, and kick a little.
        foot.position.set(side * 8 - velocity.x * 0.007 + Math.sin(time * 13 + index * 2) * 1.5, 16 - Math.max(-6, Math.min(5, velocity.y * 0.008)));
        foot.rotation = side * 0.35 - Math.max(-0.7, Math.min(0.7, velocity.x * 0.001));
      }
    });
  }

  private drawFace(mood: Mood, time: number, danger: number, lively: boolean): void {
    const g = this.face.clear();
    const { x, y } = this.look;
    const cx = x * 6;
    const cy = y * 5 - 2;
    const turned = Math.abs(x) * 1.2;
    const wide = mood === 'scared' ? 7.2 : 5.8;
    const high = mood === 'scared' ? 8.6 : 7.4;
    const blinking = mood === 'calm' && (time % 3.7 < 0.1 || (time + 1.3) % 7.1 < 0.1);
    for (const side of [-1, 1]) {
      const ex = cx + side * (6.8 - turned);
      if (mood === 'hurt') {
        // > <
        g.moveTo(ex - side * -4, cy - 4.5).lineTo(ex - side * 3, cy).lineTo(ex - side * -4, cy + 4.5).stroke({ width: 3, color: INK, join: 'round', cap: 'round' });
        continue;
      }
      if (blinking) {
        g.moveTo(ex - 5, cy).lineTo(ex + 5, cy).stroke({ width: 3, color: INK, cap: 'round' });
        continue;
      }
      g.ellipse(ex, cy, wide + 1.8, high + 1.8).fill(INK).ellipse(ex, cy, wide, high).fill(WHITE);
      const jitter = mood === 'scared' && lively ? Math.sin(time * 50 + side) * 0.8 : 0;
      const pupil = mood === 'scared' ? 2.4 : 3.8;
      g.circle(ex + x * 2.6 + jitter, cy + y * 3.6, pupil).fill(INK);
      if (mood !== 'scared') g.circle(ex + x * 2.6 + 1.2, cy + y * 3.6 - 1.4, 1.2).fill(WHITE);
      if (mood === 'slam') {
        // Lowered lids: too cool for this wall.
        const top = cy - high - 2.4;
        g.poly([ex - wide - 2.2, top, ex + wide + 2.2, top, ex + wide + 2.2, cy - 2.4 - side * 1.6, ex - wide - 2.2, cy - 2.4 + side * 1.6]).fill(INK);
      }
      if (mood === 'happy') g.rect(ex - wide - 2, cy + 3.5, wide * 2 + 4, 7).fill(this.hot ? CYAN : this.color);
    }
    const my = cy + 11;
    if (mood === 'slam') {
      g.moveTo(cx - 7, my - 1).quadraticCurveTo(cx + 1, my + 6, cx + 8, my - 3).lineTo(cx - 7, my - 1).closePath().fill(WHITE).stroke({ width: 2, color: INK, join: 'round' });
    } else if (mood === 'scared') {
      g.ellipse(cx, my + 1.5, 4 + danger, 3.5 + danger * 2).fill(INK).ellipse(cx, my + 3.4, 2.4, 1.6).fill(PINK);
    } else if (mood === 'happy') {
      g.moveTo(cx - 6, my - 2).quadraticCurveTo(cx, my + 7, cx + 6, my - 2).closePath().fill(INK);
    }
  }

  private holdWeapon(player: Readonly<PlayerState>, aim: Readonly<Vec2>, size: number, dt: number, hasCore: boolean): void {
    this.recoilLeft *= Math.exp(-14 * dt);
    this.weaponPop *= Math.exp(-12 * dt);
    this.weapon.context = this.weaponShape(player.weapon);
    this.weapon.rotation = Math.atan2(aim.y, aim.x);
    const back = 13 * this.recoilLeft - 2;
    this.weapon.position.set((-aim.x / size) * back, (-aim.y / size) * back + 3);
    const pop = 1 + this.weaponPop * 0.4 + (hasCore ? 0.05 : 0);
    // Never upside down.
    this.weapon.scale.set(pop, aim.x < 0 ? -pop : pop);
  }

  private leaveTrail(position: Readonly<Vec2>, hot: boolean, time: number): void {
    const newest = this.trail[(this.trailHead + TRAIL_POINTS - 1) % TRAIL_POINTS];
    if (newest.time >= 0 && time - newest.time < TRAIL_SPACING) return;
    const point = this.trail[this.trailHead];
    point.x = position.x;
    point.y = position.y;
    point.time = time;
    point.hot = hot;
    this.trailHead = (this.trailHead + 1) % TRAIL_POINTS;
  }

  /** Forgets the path, for jumps through space. */
  cutTrail(): void { for (const point of this.trail) point.time = -1; }

  private weaponShape(weapon: string): GraphicsContext {
    let shape = this.weaponShapes.get(weapon);
    if (!shape) {
      shape = drawWeapon(weapon);
      this.weaponShapes.set(weapon, shape);
    }
    return shape;
  }

  drawTrail(g: Graphics, time: number): void {
    const colors = this.trailColors;
    for (let index = 1; index <= TRAIL_POINTS; index += 1) {
      const from = this.trail[(this.trailHead + index - 1) % TRAIL_POINTS];
      // The last piece always reaches the player itself.
      const to = index === TRAIL_POINTS ? undefined : this.trail[(this.trailHead + index) % TRAIL_POINTS];
      const life = 1 - (time - from.time) / TRAIL_SECONDS;
      if (from.time < 0 || to?.time === -1 || life <= 0) continue;
      const hot = (to ?? from).hot;
      const color = colors.length > 0 ? colors[Math.min(colors.length - 1, Math.floor((1 - life) * colors.length))] : hot ? CYAN : this.color;
      g.moveTo(from.x, from.y).lineTo(to?.x ?? this.x, to?.y ?? this.y)
        .stroke({ width: hot ? 4 + 27 * life : 11 * life, color, alpha: clamp01((hot ? 0.75 : 0.4) * life), cap: 'round' });
    }
  }
}

/** In the hand and on pedestals: the weapon's outline, one bright body, one dark detail. */
export function drawWeapon(weapon: string, line: number = INK): GraphicsContext {
  const shape = new GraphicsContext();
  const { shape: polygons } = weaponLook(weapon);
  for (const polygon of polygons) shape.poly([...polygon]).stroke({ width: 9, color: WHITE, join: 'round' });
  for (const polygon of polygons) shape.poly([...polygon]).stroke({ width: 5, color: line, join: 'round' });
  for (const polygon of polygons) shape.poly([...polygon]).fill(YELLOW);
  shape.circle(12, 1, 4.6).fill(CREAM).stroke({ width: 2, color: INK });
  return shape;
}
