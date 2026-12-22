import { BLASTS } from './blasts';
import { slamDamage, type SimBody } from './bodies';
import type { KillSource, Vec2 } from './types';
import { distance, length } from './vector';
import type { World } from './world';

export const KILLS = {
  /** Each kill in a chain adds this share of the base loot, up to `chainMost` kills. */
  chainBonus: 0.15,
  chainMost: 12,
  volatile: { radius: 120, fullRadius: 45, bodyImpulse: 700, bodyDamage: 45, tileDamage: 30, playerImpulse: 0 },
  volatileTicks: 5,
  lightningReach: 300,
  lightningDamage: 40,
} as const;

/** Damage to bodies, who gets the credit, and everything a kill sets off. */
export class Kills {
  private sinceHeart = 0;

  constructor(private readonly world: World) {}

  /** A hard knock at this closing speed. */
  impact(body: SimBody, closing: number, source: KillSource): void {
    const damage = slamDamage(closing);
    if (damage <= 0 || body.dead) return;
    this.world.emit({ type: 'impact', position: { ...body.position }, bodyId: body.id, speed: closing, damage });
    this.damage(body, damage, source, closing);
  }

  /** Returns true if this killed the body. Only kills the player caused are reported and counted. */
  damage(body: SimBody, amount: number, source: KillSource, speed: number): boolean {
    if (body.dead) return false;
    body.health = Math.max(0, body.health - amount);
    if (body.health > 0) return false;
    this.kill(body, source, speed);
    return true;
  }

  kill(body: SimBody, source: KillSource, speed = length(body.velocity)): void {
    if (body.dead) return;
    body.health = 0;
    body.dead = true;
    if (body.owned > 0) this.credit(body, source, speed);
    body.definition.died?.(body, this.world.enemyContext);
  }

  /** All loot in a level comes through here. */
  gainLoot(position: Vec2, base: number): void {
    const { world } = this;
    const amount = Math.round(base * world.mods.loot);
    if (amount <= 0) return;
    world.state.loot += amount;
    world.emit({ type: 'loot', position: { ...position }, amount });
  }

  /** Extra loot for a long chain. */
  chainMultiplier(): number {
    return 1 + KILLS.chainBonus * Math.min(KILLS.chainMost, Math.max(0, this.world.stats.chain - 1));
  }

  private credit(body: SimBody, source: KillSource, speed: number): void {
    const { stats, mods } = this.world;
    const position = { ...body.position };
    const { ammo, loot } = body.definition;
    if (!ammo) {
      stats.kills += 1;
      stats.chain += 1;
      stats.bestChain = Math.max(stats.bestChain, stats.chain);
    }
    this.world.emit({
      type: 'kill', position, bodyId: body.id, kind: body.kind, source, speed, chain: stats.chain,
      ...(body.movedBy && { weapon: body.movedBy }),
    });
    // Crates are ammo: breaking one feeds neither the chain nor any relic but Volatile.
    if (mods.volatile) this.explodeRemains(body);
    if (ammo) return;
    this.gainLoot(position, loot * this.chainMultiplier());
    this.world.mode.killed(body);
    if (source !== 'lightning') this.arc(body);
    this.leech(position);
  }

  private explodeRemains(body: SimBody): void {
    const { blasts, mods } = this.world;
    const depth = blasts.depth + 1;
    if (depth > BLASTS.mostDepth) return;
    blasts.later({
      ...KILLS.volatile, position: { ...body.position },
      radius: KILLS.volatile.radius * mods.blastRadius,
      fullRadius: KILLS.volatile.fullRadius * mods.blastRadius,
      bodyDamage: KILLS.volatile.bodyDamage * mods.weaponDamage, relic: 'volatile', depth,
      ...(body.movedBy && { weapon: body.movedBy }),
    }, KILLS.volatileTicks);
  }

  private arc(from: SimBody): void {
    const { world } = this;
    if (world.mods.chainLightning <= 0) return;
    const reach = (body: SimBody): number => distance(body.position, from.position);
    const targets = world.bodies
      .filter((body) => !body.dead && !body.held && !body.definition.ammo && reach(body) <= KILLS.lightningReach)
      .sort((a, b) => reach(a) - reach(b) || a.id - b.id)
      .slice(0, world.mods.chainLightning);
    for (const body of targets) {
      world.emit({ type: 'relic', effect: 'lightning', position: { ...from.position }, to: { ...body.position } });
      world.motion.claim(body, from.movedBy);
      this.damage(body, KILLS.lightningDamage * world.mods.weaponDamage, 'lightning', length(body.velocity));
    }
  }

  private leech(position: Vec2): void {
    const { killsPerHeart } = this.world.mods;
    if (killsPerHeart <= 0) return;
    this.sinceHeart += 1;
    if (this.sinceHeart < killsPerHeart) return;
    this.sinceHeart = 0;
    if (this.world.vitals.heal(1)) {
      this.world.emit({ type: 'relic', effect: 'leech', position: { ...position }, to: { ...this.world.player.position } });
    }
  }
}
