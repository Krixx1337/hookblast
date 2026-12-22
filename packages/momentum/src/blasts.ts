import type { SimBody } from './bodies';
import { DEMOLITION } from './demolition';
import type { RelicEffect } from './heist-types';
import { limitLift } from './movement';
import type { Vec2, WeaponId } from './types';
import { add, direction, length, scale, sub } from './vector';
import type { World } from './world';

const UP: Vec2 = { x: 0, y: -1 };

export interface Blast {
  readonly position: Vec2;
  readonly radius: number;
  /** Full force up to here, then fading to nothing at `radius`. */
  readonly fullRadius: number;
  /** Divided by mass. */
  readonly bodyImpulse: number;
  readonly bodyDamage: number;
  readonly tileDamage: number;
  /** Tiles break out to here. Left out, a fixed share of `radius`. */
  readonly tileRadius?: number;
  /** 0 never touches the player. */
  readonly playerImpulse: number;
  /** Hits the player at full force anywhere in the radius. */
  readonly playerBoosted?: boolean;
  /** Most it can send the player up. */
  readonly lift?: number;
  readonly weapon?: WeaponId;
  /** Costs the player a heart, coming from this body. */
  readonly hurtBy?: SimBody;
  /** Not the player's doing, so what it kills or moves isn't theirs. */
  readonly hostile?: boolean;
  readonly cause?: 'hit' | 'tnt';
  readonly relic?: RelicEffect;
  /** How many relic blasts led to this one. */
  readonly depth?: number;
}

export const BLASTS = {
  /** Relic blasts set off by relic blasts stop here. */
  mostDepth: 3,
  /** Delayed blasts waiting at once. Any more are dropped. */
  mostWaiting: 48,
  perTick: 8,
} as const;

/** Every explosion in the game, now or a few ticks from now. */
export class Blasts {
  /** Depth of the relic blast being dealt with, for kills it causes. */
  depth = 0;
  private waiting: { blast: Blast; ticks: number }[] = [];

  constructor(private readonly world: World) {}

  later(blast: Blast, ticks: number): void {
    if (this.waiting.length < BLASTS.mostWaiting) this.waiting.push({ blast, ticks: Math.max(1, Math.round(ticks)) });
  }

  step(): void {
    for (const entry of this.waiting) entry.ticks -= 1;
    const due = this.waiting.filter((entry) => entry.ticks <= 0).slice(0, BLASTS.perTick);
    if (due.length === 0) return;
    this.waiting = this.waiting.filter((entry) => !due.includes(entry));
    for (const { blast } of due) this.explode(blast);
  }

  explode(blast: Blast): void {
    const { world } = this;
    if (blast.relic) world.emit({ type: 'relic', effect: blast.relic, position: { ...blast.position } });
    world.emit({ type: 'explosion', position: { ...blast.position }, radius: blast.radius });
    this.push(blast);
  }

  /** Pushes and hurts everything in range, without the bang. */
  push(blast: Blast): void {
    const { world } = this;
    const { player } = world;
    const { position, radius, fullRadius } = blast;
    const force = (reach: number): number =>
      reach >= radius ? 0 : radius <= fullRadius ? 1 : Math.min(1, (radius - reach) / (radius - fullRadius));

    if (player.alive) {
      const offset = sub(player.position, position);
      let strength = force(length(offset));
      if (blast.playerBoosted && strength > 0) strength = 1;
      const away = direction(offset, UP);
      if (strength > 0 && blast.playerImpulse > 0) {
        const impulse = blast.playerImpulse * strength * (blast.weapon ? world.mods.recoil : 1);
        const pushed = add(player.velocity, scale(away, impulse));
        player.velocity = limitLift(player.velocity, pushed, blast.lift ?? Infinity, world.control.moveX);
      }
      if (strength > 0 && blast.hurtBy) world.vitals.hurt('explosion', undefined, blast.hurtBy);
    }

    const before = this.depth;
    this.depth = blast.depth ?? 0;
    for (const body of world.bodies) {
      if (body.held || body.dead || body === blast.hurtBy) continue;
      const offset = sub(body.position, position);
      const strength = force(Math.max(0, length(offset) - body.radius));
      if (strength <= 0) continue;
      const impulse = scale(direction(offset, UP), blast.bodyImpulse * strength);
      if (blast.hostile) world.motion.shove(body, impulse);
      else world.motion.push(body, impulse, blast.weapon);
      world.kills.damage(body, blast.bodyDamage * strength, 'blast', length(body.velocity));
    }
    this.depth = before;

    if (!blast.hostile) world.hazards.popBolts(position, radius);
    world.demolition.blast(position, blast.tileRadius ?? radius * DEMOLITION.blastShare, blast.tileDamage, blast.cause ?? 'hit');
  }
}
