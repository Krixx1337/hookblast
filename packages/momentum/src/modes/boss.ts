import type { SimBody } from '../bodies';
import { DT } from '../tuning';
import type { BodyKind, Vec2 } from '../types';
import type { World } from '../world';
import { Escape, exitCentre } from './escape';
import { alive, reinforce } from './reinforcements';
import type { Mode } from './types';

export const BOSS = {
  /** Bodies kept around in each phase: things to throw, and in later phases things that bite. */
  supply: [
    { crate: 4, drone: 3 },
    { crate: 4, drone: 3, popper: 2 },
    { crate: 4, drone: 2, popper: 3, hunter: 1 },
  ] as readonly Partial<Record<BodyKind, number>>[],
  supplyEvery: 1.6,
  loot: 60,
} as const;

/** Beat the warden, then run: its death brings the place down. */
export class Boss implements Mode {
  private escape?: Escape;
  private supplyIn: number = BOSS.supplyEvery;
  private readonly warden: SimBody | undefined;

  constructor(private readonly world: World) {
    this.warden = world.bodies.find((body) => body.kind === 'warden');
    this.publish(1);
  }

  get goal(): Vec2 | undefined {
    return this.escape && exitCentre(this.world);
  }

  get coreDistance(): Float32Array | undefined {
    return this.escape?.coreDistance;
  }

  killed(): void {}

  step(): void {
    const { world, warden } = this;
    if (this.escape) {
      this.escape.step();
      return;
    }
    if (!warden || warden.dead) {
      const origin = { ...(warden ?? world.player).position };
      this.publish(BOSS.supply.length);
      this.escape = new Escape(world, origin);
      world.kills.gainLoot(origin, BOSS.loot);
      return;
    }
    const left = warden.health / warden.maxHealth;
    const phase = left > 2 / 3 ? 1 : left > 1 / 3 ? 2 : 3;
    if (phase !== world.state.boss?.phase) {
      world.emit({ type: 'boss-phase', position: { ...warden.position }, phase });
    }
    this.publish(phase);
    this.supplyIn -= DT;
    if (this.supplyIn > 0) return;
    this.supplyIn = BOSS.supplyEvery;
    const wanted = Object.entries(BOSS.supply[phase - 1]) as [BodyKind, number][];
    const missing = wanted.find(([kind, count]) => alive(world, kind) < count);
    if (missing) reinforce(world, missing[0]);
  }

  private publish(phase: number): void {
    const { warden } = this;
    if (warden) {
      this.world.state.boss = { bodyId: warden.id, health: warden.health, maxHealth: warden.maxHealth, phase };
    }
  }
}
