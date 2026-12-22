import type { Container, Graphics, Renderer } from 'pixi.js';
import type { BodyKind, RoomEvent, Vec2 } from '@hookblast/momentum';
import { ParticleSystem } from '../game/render/ParticleSystem';
import type { CueContext } from './audio';
import { CREAM, CYAN, INK, RED, WHITE, YELLOW } from './palette';

interface Ring {
  x: number; y: number;
  from: number; to: number;
  color: number; width: number;
  age: number; life: number;
  fill: boolean;
}

/** What an event does to things the effects layer doesn't draw itself. */
export interface EffectTargets {
  shake(amount: number): void;
  /** Red screen edge. */
  hurt(): void;
  squashPlayer(amount: number): void;
  pulseBody(bodyId: number, amount: number): void;
  restartBody(bodyId: number): void;
  popCharges(emphasis: number): void;
}

const MAX_RINGS = 32;
const DEBRIS: Record<BodyKind, number> = { drone: 12, crate: 8, bruiser: 24 };

export class RoomEffects {
  private readonly particles = new ParticleSystem();
  private readonly rings: Ring[] = [];
  private nextRing = 0;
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
  }

  update(dt: number): void {
    this.particles.update(dt);
    for (const ring of this.rings) ring.age += dt;
  }

  draw(g: Graphics): void {
    for (const ring of this.rings) {
      if (ring.age >= ring.life) continue;
      const t = ring.age / ring.life;
      const eased = 1 - (1 - t) ** 3;
      g.circle(ring.x, ring.y, ring.from + (ring.to - ring.from) * eased);
      if (ring.fill) g.fill({ color: ring.color, alpha: 0.8 * (1 - t) });
      else g.stroke({ width: ring.width * (1 - t) + 1, color: ring.color, alpha: 1 - t });
    }
  }

  handle(event: RoomEvent, context: CueContext, velocity: Readonly<Vec2>, aim: Readonly<Vec2>): void {
    const { targets } = this;
    const at = event.position;
    switch (event.type) {
      case 'fire':
        this.sparks(at, YELLOW, 6, [140, 380], aim, 0.7);
        targets.shake(0.08);
        break;
      case 'dry-fire':
        this.sparks(at, WHITE, 3, [40, 110], aim, 0.8);
        targets.popCharges(-1);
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
        if (force > 0.6) targets.shake(0.12);
        break;
      }
      case 'respawn':
        this.ring(at, WHITE, 60, 14, 0.3, 5);
        targets.squashPlayer(-0.3);
        break;
      case 'charge-gained':
        targets.popCharges(1);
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
        targets.shake(0.1);
        break;
      case 'explosion':
        if (this.flashes) this.ring(at, YELLOW, 20, event.radius * 0.6, 0.14, 0, true);
        this.ring(at, YELLOW, 20, event.radius, 0.28, 9);
        this.sparks(at, YELLOW, 16, [180, 620]);
        targets.shake(0.16);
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
          targets.shake(0.2 + force * 0.2 + (event.kind === 'bruiser' ? 0.2 : 0));
        }
        break;
      }
      case 'player-hit':
        this.ring(at, RED, 16, 90, 0.3, 10);
        this.sparks(at, RED, 16, [200, 620]);
        targets.shake(0.55);
        targets.squashPlayer(0.35);
        targets.hurt();
        break;
      case 'fell':
        this.debris(at, RED, 14, 700, { x: 0, y: -1 });
        targets.shake(0.3);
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
