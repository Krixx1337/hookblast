import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { TUNING, type PlayerState, type Vec2 } from '@hookblast/momentum';
import { CYAN, INK, WHITE, YELLOW } from './palette';
import { weaponLook } from './weapons';

const HALF = TUNING.player.halfSize;
const TRAIL_POINTS = 32;
const TRAIL_SECONDS = 0.26;
/** Keeps the trail the same length on a 240 Hz screen. */
const TRAIL_SPACING = 1 / 100;

interface TrailPoint { x: number; y: number; time: number; hot: boolean }

export class PlayerView extends Container {
  private readonly glow = new Graphics();
  private readonly stretch = new Container();
  private readonly upright = new Container();
  private readonly calm: GraphicsContext;
  private readonly hot: GraphicsContext;
  private readonly shape: Graphics;
  private readonly eyes = new Graphics();
  private readonly weapon = new Graphics();
  private readonly weaponShapes = new Map<string, GraphicsContext>();
  private recoilLeft = 0;
  private weaponPop = 0;
  private readonly trail: TrailPoint[] = Array.from({ length: TRAIL_POINTS }, () => ({ x: 0, y: 0, time: -1, hot: false }));
  private trailHead = 0;
  /** Positive is flat and wide, negative is tall and thin. */
  private squash = 0;
  private squashVelocity = 0;
  private heat = 0;

  constructor() {
    super();
    for (const [radius, alpha] of [[44, 0.1], [34, 0.16], [26, 0.26]]) this.glow.circle(0, 0, radius).fill({ color: CYAN, alpha });
    const body = () => new GraphicsContext().roundRect(-HALF, -HALF, HALF * 2, HALF * 2, 6);
    this.calm = body().fill(INK).stroke({ width: 2.5, color: WHITE, alignment: 1 });
    this.hot = body().fill(CYAN).stroke({ width: 2.5, color: WHITE, alignment: 1 });
    this.shape = new Graphics(this.calm);
    this.eyes.roundRect(-5.5, -4, 4, 8, 2).roundRect(1.5, -4, 4, 8, 2).fill(WHITE);
    this.upright.addChild(this.shape, this.eyes);
    this.stretch.addChild(this.upright);
    this.addChild(this.glow, this.stretch, this.weapon);
  }

  reset(): void {
    for (const point of this.trail) point.time = -1;
    this.squash = this.squashVelocity = this.heat = this.recoilLeft = this.weaponPop = 0;
  }

  /** Kicks the squash spring: positive for landings, negative for jumps. */
  kick(amount: number): void {
    this.squash = Math.max(-0.35, Math.min(0.45, this.squash + amount));
    this.squashVelocity = 0;
  }

  /** Knocks the weapon back, 0..1, and squashes the player with it. */
  recoil(kick: number): void {
    this.recoilLeft = Math.max(this.recoilLeft, kick);
    if (kick > 0.2) this.kick(kick * 0.35);
  }

  showWeapon(): void { this.weaponPop = 1; }

  update(player: Readonly<PlayerState>, position: Readonly<Vec2>, dt: number, time: number): void {
    this.visible = player.alive;
    if (!player.alive) {
      for (const point of this.trail) point.time = -1;
      return;
    }
    this.position.set(position.x, position.y);
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 240) {
      const step = Math.min(left, 1 / 240);
      this.squashVelocity += (-520 * this.squash - 26 * this.squashVelocity) * step;
      this.squash += this.squashVelocity * step;
    }
    const speed = Math.hypot(player.velocity.x, player.velocity.y);
    const pull = 1 + Math.min(0.38, Math.max(0, speed - 350) / 4200);
    const angle = Math.atan2(player.velocity.y, player.velocity.x);
    this.stretch.rotation = angle;
    this.stretch.scale.set(pull, 1 / pull);
    this.upright.rotation = -angle;
    this.upright.scale.set(1 + this.squash, 1 - this.squash);
    // Squash towards the feet rather than the middle.
    this.upright.y = player.grounded ? HALF * this.squash : 0;

    this.heat += ((player.slamming ? 1 : 0) - this.heat) * (1 - Math.exp(-18 * dt));
    this.glow.visible = this.heat > 0.02;
    this.glow.alpha = this.heat;
    this.glow.scale.set(0.8 + this.heat * 0.25 + Math.sin(time * 24) * 0.04);
    const context = player.slamming ? this.hot : this.calm;
    if (this.shape.context !== context) {
      this.shape.context = context;
      this.eyes.tint = player.slamming ? INK : WHITE;
    }
    const aim = Math.hypot(player.aim.x, player.aim.y) || 1;
    this.eyes.position.set((player.aim.x / aim) * 5, (player.aim.y / aim) * 5);

    this.recoilLeft *= Math.exp(-14 * dt);
    this.weaponPop *= Math.exp(-12 * dt);
    this.weapon.context = this.weaponShape(player.weapon);
    this.weapon.rotation = Math.atan2(player.aim.y, player.aim.x);
    this.weapon.position.set((-player.aim.x / aim) * 12 * this.recoilLeft, (-player.aim.y / aim) * 12 * this.recoilLeft);
    this.weapon.scale.set(1 + this.weaponPop * 0.4);

    const newest = this.trail[(this.trailHead + TRAIL_POINTS - 1) % TRAIL_POINTS];
    if (newest.time >= 0 && time - newest.time < TRAIL_SPACING) return;
    const point = this.trail[this.trailHead];
    point.x = position.x;
    point.y = position.y;
    point.time = time;
    point.hot = player.slamming;
    this.trailHead = (this.trailHead + 1) % TRAIL_POINTS;
  }

  private weaponShape(weapon: string): GraphicsContext {
    let shape = this.weaponShapes.get(weapon);
    if (!shape) {
      shape = new GraphicsContext();
      const { shape: polygons } = weaponLook(weapon);
      for (const polygon of polygons) shape.poly([...polygon]).stroke({ width: 5, color: INK, join: 'round' });
      for (const polygon of polygons) shape.poly([...polygon]).fill(YELLOW);
      this.weaponShapes.set(weapon, shape);
    }
    return shape;
  }

  drawTrail(g: Graphics, time: number): void {
    for (let index = 1; index <= TRAIL_POINTS; index += 1) {
      const from = this.trail[(this.trailHead + index - 1) % TRAIL_POINTS];
      // The last piece always reaches the player itself.
      const to = index === TRAIL_POINTS ? undefined : this.trail[(this.trailHead + index) % TRAIL_POINTS];
      const life = 1 - (time - from.time) / TRAIL_SECONDS;
      if (from.time < 0 || to?.time === -1 || life <= 0) continue;
      g.moveTo(from.x, from.y).lineTo(to?.x ?? this.x, to?.y ?? this.y).stroke((to ?? from).hot
        ? { width: 4 + 22 * life, color: CYAN, alpha: 0.6 * life, cap: 'round' }
        : { width: 5 * life, color: WHITE, alpha: 0.25 * life, cap: 'round' });
    }
  }
}
