import { TILE_SIZE, type Pickup } from './heist-types';
import { DT, TUNING } from './tuning';
import type { Vec2 } from './types';
import { add, distance, scale, sub, sweepCircles } from './vector';
import type { World } from './world';

export const PICKUPS = {
  radius: 14,
  gemLoot: 5,
  /** For a weapon the player already has. */
  spareWeaponLoot: 40,
  /** For a heart at full health. */
  spareHeartLoot: 25,
  magnetSpeed: 900,
  magnetAcceleration: 5000,
} as const;

interface SimPickup extends Pickup {
  /** Once pulled, it keeps coming. */
  speed: number;
}

export class Pickups {
  items: SimPickup[];

  constructor(private readonly world: World) {
    this.items = world.level.pickups.map((spawn) => ({ ...spawn, id: world.takeId(), position: { ...spawn.position }, speed: 0 }));
  }

  step(): void {
    const { world } = this;
    const { player, control, mods, state } = world;
    if (!player.alive || state.phase === 'finished') return;
    const reach = PICKUPS.radius + TUNING.player.halfSize + 6;
    this.items = this.items.filter((item) => {
      const away = distance(item.position, player.position);
      const before = item.position;
      if (item.kind !== 'weapon' && (item.speed > 0 || (away <= mods.magnetRange && this.sees(item.position)))) {
        item.speed = Math.min(PICKUPS.magnetSpeed, item.speed + PICKUPS.magnetAcceleration * DT);
        const step = Math.min(away, item.speed * DT);
        if (away > 0) item.position = add(item.position, scale(sub(player.position, item.position), step / away));
      }
      if (sweepCircles(control.previousPosition, player.position, before, item.position, reach) === undefined) return true;
      this.take(item);
      return false;
    });
  }

  private sees(position: Vec2): boolean {
    // Close ones come round a corner; far ones only when in the open.
    return distance(position, this.world.player.position) < TILE_SIZE * 2
      || !this.world.grid.castSegment(position, this.world.player.position);
  }

  private take({ kind, position, weapon }: SimPickup): void {
    const { world } = this;
    world.emit({ type: 'pickup', position: { ...position }, kind, ...(weapon && { weapon }) });
    if (kind === 'gem') {
      world.state.gemsFound += 1;
      world.kills.gainLoot(position, PICKUPS.gemLoot);
    } else if (kind === 'heart') {
      if (!world.vitals.heal(1)) world.kills.gainLoot(position, PICKUPS.spareHeartLoot);
    } else if (weapon && !world.arsenal.gain(weapon)) world.kills.gainLoot(position, PICKUPS.spareWeaponLoot);
  }
}
