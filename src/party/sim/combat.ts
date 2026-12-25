import { add, applyImpulse, clamp, dot, length, normalizeOrZero, scale, sub, type Vec2 } from '@hookblast/physics';
import { batAway, type Disc } from './boomerangs';
import { pushBall } from './events';
import { chillOf, freeze, smashIce } from './ice';
import { effectOf, MODS } from './mods';
import { stagger } from './motion';
import { physicsAt } from './physics';
import { canHurt, mates } from './rules';
import { alive, emit, type Body, type Influence, type State } from './state';
import { blockDistance, damageBlocks, supportOf, terrainOf } from './terrain';
import {
  BALL_BLAST, BOWL, DEFLECT_SPEED, HIT_LIFT, SOLID, STAGGER, TUNING,
} from './tuning';
import type { Block, ModId, Seat, Shot, Trick, WeaponId } from './types';

/** A push this strong throws somebody off a floor, hole or no hole. */
const LAUNCH = 1500;
/** How long a push can earn a knockout. */
const CREDIT_TICKS = 240;

export function influence(round: State, victim: Body, by: Seat, how: Influence['how'], strength: number): void {
  if (by === victim.seat) return;
  victim.influences.push({ by, how, strength, tick: round.tick });
  // Whoever gets knocked off always has a jump left to come back with.
  if (how === 'blast' && round.rules.spareJump) victim.airJumpsUsed = 0;
}

/** Drop pushes that are too old to matter, or that the victim has clearly shrugged off. */
export function forgetInfluences(round: State): void {
  for (const player of round.players) {
    player.footing = player.grounded ? player.footing + 1 : 0;
    player.influences = player.footing >= 30 ? []
      : player.influences.filter(({ tick }) => round.tick - tick < CREDIT_TICKS);
  }
}

interface Credit { by?: Seat; how: Influence['how'] | 'cut' | 'burst' | 'crush'; trick?: Trick }

/** Who gets the knockout: whoever took them out, else the hook holding them now, else the strongest push, fading with age. */
export function creditFor(round: State, victim: Body): Credit | undefined {
  if (victim.taken) return victim.taken;
  if (victim.crushedBy !== undefined) return { by: victim.crushedBy === 'nobody' ? undefined : victim.crushedBy, how: 'crush' };
  if (victim.heldBy !== undefined) return { by: victim.heldBy, how: 'hook' };
  const weight = ({ strength, tick }: Influence) => strength * (1 - (round.tick - tick) / (CREDIT_TICKS * 1.5));
  // On a dead heat the later one wins; two on the same tick stay in the order they landed.
  const [best] = [...victim.influences].sort((a, b) => weight(b) - weight(a) || b.tick - a.tick);
  if (!best) return undefined;
  const theirs = victim.influences.filter(({ by }) => by === best.by);
  const strongest = Math.max(...theirs.filter(({ how }) => how === 'blast').map(({ strength }) => strength));
  // The blast that breaks your floor also pushes you. Unless it threw you off anyway, the hole got you.
  const dropped = best.how === 'blast' && strongest < LAUNCH && theirs.some(({ how }) => how === 'floor');
  return { by: best.by, how: dropped ? 'floor' : best.how };
}

/** The speed one full-strength hit adds. */
export function hitPower(round: State, { position, wobble }: Pick<Body, 'position' | 'wobble'>, weapon: WeaponId, mod?: ModId): number {
  const { base, gain } = physicsAt(round, position, mod).hits[weapon];
  return (base + gain * wobble) * (mod && MODS[mod].harder || 1);
}

export function blastFalloff(distance: number, { radius, core }: { radius: number; core: number }): number {
  return clamp((radius - distance) / (radius - core), 0, 1);
}

/**
 * Where hits catch or take out, they do nothing to whoever just came back, and to nobody once it is decided. Nowhere do they
 * do anything to whoever has the bomb, or everybody else would keep them away until it goes off.
 */
export const untouchable = ({ rules: { strike }, over, tick, bomb }: State, { seat, safeUntil = 0 }: Body): boolean =>
  bomb?.holder === seat || strike !== 'throw' && (over || safeUntil > tick);

/**
 * Every weapon's hit on a rival comes through here, and `Rules.strike` says what a solid one does. A throw goes further
 * the wobblier the victim, and leaves them wobblier.
 */
export function hit(round: State, victim: Body, by: Seat, weapon: WeaponId, direction: Vec2, strength: number, { solid = strength >= SOLID, trick, mod }: { solid?: boolean; trick?: Trick; mod?: ModId } = {}): void {
  const { rules } = round;
  if (untouchable(round, victim)) return;
  if (solid && rules.strike === 'catch') {
    round.strikes.push({ by, victim: victim.seat });
    return;
  }
  if (solid && rules.strike === 'out') {
    // The first to get them gets the credit.
    victim.taken ??= { by, how: weapon === 'boomerang' ? 'cut' : 'burst', ...(trick && { trick }) };
    return;
  }
  // A hit that passes the bomb on throws like any other: ice would stop it short, and melt at once.
  const chill = chillOf(round, victim, round.bomb?.holder === by ? undefined : mod);
  const force = chill === 'freeze' ? rules.freeze.push : chill ? rules.freeze.smash : 1;
  const power = hitPower(round, victim, weapon, mod) * strength * rules.knock * force;
  const wobble = physicsAt(round, victim.position, mod).hits[weapon].wobble * (0.35 + 0.65 * strength);
  const way = effectOf(mod) === 'pull' ? scale(direction, -1) : direction;
  knock(round, victim, by, weapon, way, power, wobble);
  if (chill === 'freeze') freeze(round, victim, by);
}

export function knock(
  round: State, victim: Body, by: Seat, weapon: WeaponId | 'body', direction: Vec2, power: number, wobble: number,
): void {
  // Straight down stays straight down; anything sideways gets lifted off the floor.
  const lifted = normalizeOrZero({ x: direction.x, y: direction.y - HIT_LIFT * Math.abs(direction.x) });
  applyImpulse(victim, scale(lifted, power));
  victim.wobble += wobble;
  victim.hitAt = round.tick;
  victim.footing = 0;
  if (victim.charge) victim.charge = 0;
  stagger(victim, power, weapon === 'grenade' ? STAGGER.grenade : STAGGER.most);
  influence(round, victim, by, 'blast', power);
  smashIce(round, victim, by);
  emit(round, { type: 'hit', seat: victim.seat, by, power, wobble: victim.wobble, weapon });
}

/** Your own blast: always the same push, with full control. */
export function selfPush(round: State, player: Body, weapon: WeaponId, delta: Vec2): void {
  applyImpulse(player, delta);
  emit(round, { type: 'hit', seat: player.seat, by: player.seat, power: length(delta), wobble: player.wobble, weapon });
}

/** Send a rival's shot back. From now on it is yours, unless it is a boomerang: that only gets knocked away. */
export function deflect(shot: Shot, by: Seat, direction: Vec2): void {
  // Whoever is on a spear gets hit instead.
  if (shot.carrying) return;
  if (shot.kind === 'boomerang') return batAway(shot as Disc, direction);
  shot.velocity = scale(direction, DEFLECT_SPEED);
  if (shot.wall) {
    // Off what it is stuck to, or it would hit that again at once.
    const into = Math.min(0, dot(shot.velocity, shot.wall));
    shot.velocity = sub(shot.velocity, scale(shot.wall, 2 * into));
    shot.position = add(shot.position, scale(shot.wall, 0.6));
  }
  shot.owner = by;
  shot.age = 0;
  shot.fresh = shot.resting = shot.stuckTo = shot.wall = shot.pointing = undefined;
}

/** A thrown player takes others down like a bowling ball, for whoever threw them. */
export function bowl(round: State, before: readonly Vec2[]): void {
  if (!round.rules.bowl) return;
  for (const player of alive(round)) {
    const thrower = player.tumble ? creditFor(round, player)?.by : undefined;
    if (thrower === undefined) continue;
    for (const other of alive(round)) {
      if (other === player || !canHurt(round, thrower, other.seat) || round.bomb?.holder === other.seat) continue;
      const offset = sub(other.position, player.position);
      const direction = normalizeOrZero(offset);
      const approach = dot(sub(before[player.seat], before[other.seat]), direction);
      if (length(offset) > TUNING.characterCollisionSoftRange || approach < BOWL.speed) continue;
      knock(round, other, thrower, 'body', direction, approach * (BOWL.transfer + 0.5 * other.wobble), BOWL.wobble);
      player.velocity = sub(before[player.seat], scale(direction, approach * 0.7));
      break;
    }
  }
}

interface Charge { radius: number; core: number; /** Speed for its owner. */ self: number; /** How near it breaks tiles. */ bite: number; strength: number; /** Solid right to its edge, for rivals in plain view. */ solid?: boolean }
/** A blast this near the middle of a body has no side to push from. Only point-blank shots get there. */
const INSIDE = 10;

/** Whether a wall is between somebody and a blast. Not the one it went off against: that is where most of them are. */
export function walled(round: State, from: Vec2, blast: Vec2): boolean {
  const wall = terrainOf(round).bodies.castSegment(from, blast);
  return !!wall && wall.distance < length(sub(blast, from)) - 1;
}

/** `way` is where the shot was going: with the blast right inside them, that is where a rival goes. */
export function explode(round: State, center: Vec2, owner: Seat, weapon: WeaponId, charge?: Charge, way?: Vec2, mod?: ModId): void {
  charge ??= { ...physicsAt(round, center, mod).blast, strength: 1 };
  const { radius, bite, strength: force, solid } = charge;
  const position = { ...center };
  emit(round, { type: 'blast', position, radius, weapon, owner });
  for (const player of alive(round)) {
    const offset = sub(player.position, position);
    const strength = blastFalloff(length(offset), charge);
    if (!strength) continue;
    const direction = length(offset) > 0 ? normalizeOrZero(offset) : { x: 0, y: -1 };
    if (player.seat === owner) selfPush(round, player, weapon, scale(direction, charge.self * strength));
    else if (canHurt(round, owner, player.seat)) {
      // Nobody is caught or taken out through a wall.
      const covered = round.rules.strike !== 'throw' && walled(round, player.position, position);
      if (solid && covered) continue;
      hit(round, player, owner, weapon, way && length(offset) < INSIDE ? way : direction, strength * force, { solid: !covered && (solid || strength * force >= SOLID), mod });
    }
  }
  for (const shot of round.shots) {
    if (shot.owner === owner || mates(round, shot.owner, owner) || shot.kind === 'balloon') continue;
    const offset = sub(shot.position, position);
    const strength = blastFalloff(length(offset), charge);
    if (strength > 0.15) deflect(shot, owner, normalizeOrZero(offset));
  }
  if (effectOf(mod) === 'pull') {
    const { ball } = round;
    if (ball) {
      const offset = sub(position, ball.position);
      const strength = blastFalloff(length(offset) - ball.radius / 2, BALL_BLAST);
      if (strength > 0) pushBall(round, { by: owner, weapon, way: length(offset) ? normalizeOrZero(offset) : { x: 0, y: -1 }, strength });
    }
  } else pushBall(round, { by: owner, weapon, blast: position });
  for (const pendulum of round.pendulums) {
    const block = round.blocks.find(({ id }) => id === pendulum.block)!;
    const offset = sub({ x: block.x + block.width / 2, y: block.y + block.height / 2 }, position);
    const strength = blastFalloff(length(offset) - block.width / 2, charge);
    if (!strength) continue;
    const along = normalizeOrZero(offset).x * Math.cos(pendulum.angle);
    pendulum.spin += along * strength * 900 / pendulum.length;
    pendulum.pushedBy = { by: owner, tick: round.tick };
  }

  const struck = round.blocks.filter(block => block.kind === 'brittle' && !block.broken && blockDistance(block, position) < bite);
  if (!struck.length) return;
  undercut(round, struck, position, owner);
}

/** One blast on these brittle blocks. Whoever loses their footing owes it to `owner`. */
export function undercut(round: State, blocks: readonly Block[], position: Vec2, owner: Seat): void {
  const footings = alive(round).map(player => ({ player, floor: supportOf(round, player.position, 6) }));
  const broken = damageBlocks(round, blocks, position, owner);
  for (const { player, floor } of footings) {
    if (floor && broken.includes(floor) && !supportOf(round, player.position, 6)) influence(round, player, owner, 'floor', 620);
  }
}
