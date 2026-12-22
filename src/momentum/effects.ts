import type { Container, Graphics, Renderer } from 'pixi.js';
import type { BodyKind, PlayerState, RoomEvent, Vec2 } from '@hookblast/momentum';
import { ParticleSystem } from '../game/render/ParticleSystem';
import type { CueContext } from './audio';
import { fadeOut } from './geometry';
import { weaponLook, type WeaponLook } from './weapons';
import { CREAM, CYAN, INK, RED, WHITE, YELLOW } from './palette';

interface Ring {
  x: number; y: number;
  from: number; to: number;
  color: number; width: number;
  age: number; life: number;
  fill: boolean;
}

interface Trace {
  fromX: number; fromY: number;
  toX: number; toY: number;
  tracer: WeaponLook['tracer'];
  age: number;
}

/** What an event does to things the effects layer doesn't draw itself. */
export interface EffectTargets {
  shake(amount: number): void;
  /** Red screen edge. */
  hurt(): void;
  squashPlayer(amount: number): void;
  pulseBody(bodyId: number, amount: number): void;
  restartBody(bodyId: number): void;
  /** Knocks the player's weapon back, 0..1. */
  recoil(kick: number): void;
  /** Pops the weapon in hand. */
  showWeapon(): void;
}

/** Blasts further away than this, about the edge of the view, don't shake it. */
const SHAKE_REACH = 900;
const MAX_RINGS = 32;
/** Enough for a full shotgun blast on top of steady gatling fire. */
const MAX_TRACES = 32;
const DEBRIS: Record<BodyKind, number> = { drone: 12, crate: 8, bruiser: 24 };

export class RoomEffects {
  private readonly particles = new ParticleSystem();
  private readonly rings: Ring[] = [];
  private nextRing = 0;
  private readonly traces: Trace[] = [];
  private nextTrace = 0;
  /** Only the player fires, so one is enough. */
  private flash?: { look: WeaponLook; angle: number; age: number; size: number };
  /** Off for prefers-reduced-motion: no filled flashes. */
  flashes = true;

  constructor(private readonly targets: EffectTargets) {}

  init(renderer: Renderer, layer: Container): void {
    this.particles.init(renderer);
    this.particles.setLimit(400);
    layer.addChild(this.particles);
  }

  clear(): void {
    this.particles.clear();
    for (const ring of this.rings) ring.age = ring.life;
    for (const trace of this.traces) trace.age = Infinity;
    this.flash = undefined;
  }

  update(dt: number): void {
    this.particles.update(dt);
    for (const ring of this.rings) ring.age += dt;
    for (const trace of this.traces) trace.age += dt;
    if (this.flash) this.flash.age += dt;
  }

  /** Fills go under the player and bodies, so a blast never hides them. Outlines go on top. */
  draw(under: Graphics, over: Graphics): void {
    for (const ring of this.rings) {
      if (ring.age >= ring.life) continue;
      const t = ring.age / ring.life;
      const eased = 1 - (1 - t) ** 3;
      const g = ring.fill ? under : over;
      g.circle(ring.x, ring.y, ring.from + (ring.to - ring.from) * eased);
      if (ring.fill) g.fill({ color: ring.color, alpha: 0.8 * (1 - t) });
      else g.stroke({ width: ring.width * (1 - t) + 1, color: ring.color, alpha: 1 - t });
    }
  }

  /** Muzzle flash and tracers. The flash stays on the player, who may be moving fast. */
  drawShots(under: Graphics, g: Graphics, player: Readonly<Vec2>): void {
    for (const { fromX, fromY, toX, toY, tracer, age } of this.traces) {
      const t = age / tracer.life;
      if (t >= 1) continue;
      const head = Math.min(1, t + tracer.streak);
      g.moveTo(fromX + (toX - fromX) * t, fromY + (toY - fromY) * t).lineTo(fromX + (toX - fromX) * head, fromY + (toY - fromY) * head)
        .stroke({ width: tracer.width, color: YELLOW, alpha: 1 - t * 0.5, cap: 'round' });
    }
    const { flash } = this;
    if (!flash) return;
    const { look, angle, age, size } = flash;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const wedge = (start: number, length: number, width: number, color: number, alpha: number) => {
      const x = player.x + cos * start;
      const y = player.y + sin * start;
      g.poly([
        x - sin * width * 0.18, y + cos * width * 0.18,
        x + cos * length * 0.6 - sin * width * 0.5, y + sin * length * 0.6 + cos * width * 0.5,
        x + cos * length, y + sin * length,
        x + cos * length * 0.6 + sin * width * 0.5, y + sin * length * 0.6 - cos * width * 0.5,
        x + sin * width * 0.18, y - cos * width * 0.18,
      ]).fill({ color, alpha });
    };
    // The jet outlasts the gap between shots, so steady fire burns as one flame.
    if (look.jet && age < 0.11) {
      const fade = 1 - age / 0.11;
      wedge(34, 105 * size * (0.6 + 0.4 * fade), 34, YELLOW, 0.5 * fade + 0.2);
      wedge(34, 58 * size, 17, WHITE, 0.5 + 0.3 * fade);
      if (this.flashes) under.circle(player.x, player.y, 58 * size).fill({ color: YELLOW, alpha: 0.1 * fade });
    }
    if (age >= look.flash.life) return;
    const left = 1 - age / look.flash.life;
    wedge(34, look.flash.length * size, look.flash.width * (0.5 + 0.5 * left), YELLOW, left);
    wedge(34, look.flash.length * size * 0.55, look.flash.width * 0.5 * left, WHITE, left);
  }

  handle(event: RoomEvent, context: CueContext, { position, velocity, aim }: Readonly<PlayerState>): void {
    const { targets } = this;
    const at = event.position;
    const blastShake = (radius: number) => {
      targets.shake(0.2 * fadeOut(Math.hypot(at.x - position.x, at.y - position.y), radius, SHAKE_REACH));
    };
    switch (event.type) {
      case 'fire': {
        const look = weaponLook(event.weapon);
        const { count, speed, spread } = look.sparks;
        const { direction } = event;
        this.sparks({ x: at.x + direction.x * 34, y: at.y + direction.y * 34 }, YELLOW, count, [speed * 0.35, speed], direction, spread);
        this.flash = { look, angle: Math.atan2(direction.y, direction.x), age: 0, size: 0.8 + Math.random() * 0.4 };
        targets.recoil(look.kick);
        break;
      }
      case 'weapon-switch':
        targets.showWeapon();
        break;
      case 'trace': {
        this.trace(at, event.to, weaponLook(event.weapon).tracer);
        this.sparks(event.to, YELLOW, event.bodyId === undefined ? 1 : 2, [60, 220]);
        if (event.bodyId !== undefined) targets.pulseBody(event.bodyId, 0.25);
        break;
      }
      case 'vortex-open':
        this.ring(at, YELLOW, 10, event.radius, 0.2, 6);
        break;
      case 'vortex-pop':
        if (this.flashes) this.ring(at, YELLOW, 10, event.radius * 0.35, 0.12, 0, true);
        this.ring(at, YELLOW, event.radius * 0.2, event.radius, 0.26, 12);
        this.sparks(at, YELLOW, 20, [260, 900]);
        blastShake(event.radius);
        break;
      case 'weapons-reloaded':
        this.ring(at, YELLOW, 70, 22, 0.22, 7);
        this.sparks(at, YELLOW, 8, [120, 260]);
        targets.showWeapon();
        break;
      case 'jump':
        this.dust(at, 6, 160);
        targets.squashPlayer(-0.25);
        break;
      case 'air-jump':
        this.ring(at, WHITE, 8, 34, 0.22, 4);
        targets.squashPlayer(-0.3);
        break;
      case 'land': {
        const force = Math.min(1, Math.max(0, context.fallSpeed - 200) / 1200);
        targets.squashPlayer(0.1 + force * 0.32);
        if (force > 0) this.dust(at, 3 + Math.round(force * 12), 120 + force * 260);
        break;
      }
      case 'respawn':
        this.ring(at, WHITE, 60, 14, 0.3, 5);
        targets.squashPlayer(-0.3);
        break;
      case 'hook-launch':
        this.sparks(at, CREAM, 3, [80, 200], aim, 0.5);
        break;
      case 'hook-miss':
        this.sparks(at, WHITE, 4, [30, 120]);
        break;
      case 'hook-release':
        // The rope vanishing and its sound are the whole message.
        break;
      case 'hook-attach':
        this.sparks(at, CREAM, 8, [100, 320]);
        this.ring(at, CREAM, 4, 24, 0.18, 4);
        if (event.bodyId !== undefined) targets.pulseBody(event.bodyId, 0.6);
        break;
      case 'catch':
        this.ring(at, CYAN, 36, 14, 0.18, 5);
        if (event.bodyId !== undefined) targets.pulseBody(event.bodyId, 0.8);
        targets.squashPlayer(0.15);
        break;
      case 'throw':
        this.sparks(at, CYAN, 10, [200, 560], event.direction, 0.6);
        targets.pulseBody(event.bodyId, 1);
        targets.squashPlayer(-0.18);
        break;
      case 'explosion':
        if (this.flashes) this.ring(at, YELLOW, 20, event.radius * 0.6, 0.14, 0, true);
        this.ring(at, YELLOW, 20, event.radius, 0.28, 9);
        this.sparks(at, YELLOW, 16, [180, 620]);
        blastShake(event.radius);
        break;
      case 'impact': {
        const force = Math.min(1, event.speed / 2000);
        this.sparks(at, WHITE, 3 + Math.round(force * 9), [100, 200 + force * 500]);
        targets.pulseBody(event.bodyId, 0.3 + force * 0.7);
        break;
      }
      case 'kill': {
        const force = Math.min(1, event.speed / 2200);
        const mine = context.chainKill;
        const along = event.source === 'slam' ? velocity : undefined;
        this.debris(at, INK, DEBRIS[event.kind], 260 + force * 700, along);
        this.debris(at, mine ? CYAN : CREAM, Math.round(DEBRIS[event.kind] * 0.7), 300 + force * 800, along);
        this.ring(at, mine ? CYAN : CREAM, 12, 60 + force * 70, 0.3, 8);
        if (mine) {
          if (this.flashes) this.ring(at, WHITE, 10, 40, 0.09, 0, true);
          targets.shake(0.18 + force * 0.12 + (event.kind === 'bruiser' ? 0.12 : 0));
        }
        break;
      }
      case 'player-hit':
        this.ring(at, RED, 16, 90, 0.3, 10);
        this.sparks(at, RED, 16, [200, 620]);
        targets.shake(0.4);
        targets.squashPlayer(0.35);
        targets.hurt();
        break;
      case 'fell':
        this.debris(at, RED, 14, 700, { x: 0, y: -1 });
        targets.shake(0.2);
        break;
      case 'chain-lost':
        // The HUD counter drops and dims; nothing in the world needs to.
        break;
      case 'windup':
        this.ring(at, RED, 70, 30, 0.3, 6);
        break;
      case 'body-spawn':
        targets.restartBody(event.bodyId);
        this.ring(at, CREAM, 40, 16, 0.3, 3);
        break;
      default:
        event satisfies never;
    }
  }

  /** A body that died without the player's help. */
  puff(at: Vec2): void {
    this.debris(at, INK, 8, 260);
    this.ring(at, CREAM, 8, 30, 0.2, 3);
  }

  private ring(at: Readonly<Vec2>, color: number, from: number, to: number, life: number, width: number, fill = false): void {
    let ring = this.rings[this.nextRing];
    if (!ring) {
      ring = { x: 0, y: 0, from: 0, to: 0, color: 0, width: 0, age: 0, life: 0, fill };
      this.rings[this.nextRing] = ring;
    }
    this.nextRing = (this.nextRing + 1) % MAX_RINGS;
    ring.x = at.x;
    ring.y = at.y;
    ring.from = from;
    ring.to = to;
    ring.color = color;
    ring.life = life;
    ring.width = width;
    ring.fill = fill;
    ring.age = 0;
  }

  private trace(from: Readonly<Vec2>, to: Readonly<Vec2>, tracer: WeaponLook['tracer']): void {
    // Start at the muzzle, unless the target is closer than that.
    const distance = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const skip = Math.min(0.9, 34 / distance);
    this.traces[this.nextTrace] = {
      fromX: from.x + (to.x - from.x) * skip, fromY: from.y + (to.y - from.y) * skip, toX: to.x, toY: to.y, tracer, age: 0,
    };
    this.nextTrace = (this.nextTrace + 1) % MAX_TRACES;
  }

  private sparks(
    position: Vec2, color: number, count: number, speed: readonly [number, number], direction?: Readonly<Vec2>, spread?: number,
  ): void {
    this.particles.spawnBurst({
      position, count, colors: [color, WHITE], speed, life: [0.12, 0.3], scale: [3.5, 0.5], alpha: [1, 0.4],
      direction: direction as Vec2 | undefined, spread, chunk: true,
    });
  }

  private debris(position: Vec2, color: number, count: number, speed: number, direction?: Readonly<Vec2>): void {
    this.particles.spawnBurst({
      position, count, colors: [color], speed: [speed * 0.25, speed], life: [0.3, 0.7], scale: [7, 1], alpha: [1, 0.8],
      gravity: 1400, direction: direction as Vec2 | undefined, spread: 1.6, chunk: true,
    });
  }

  private dust(at: Readonly<Vec2>, count: number, speed: number): void {
    this.particles.spawnBurst({
      position: { x: at.x, y: at.y + 12 }, count, colors: [WHITE], speed: [speed * 0.3, speed], life: [0.15, 0.4],
      scale: [5, 1], alpha: [0.6, 0], direction: { x: 0, y: -1 }, spread: 2.8,
    });
  }
}
