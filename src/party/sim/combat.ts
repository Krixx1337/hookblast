import { applyImpulse, clamp, length, normalizeOrZero, scale, sub, type Vec2 } from '@hookblast/physics';
import { smashBall } from './events/volley';
import { dropHook } from './hooks';
import { stagger } from './motion';
import { alive, emit, type Body, type Influence, type State } from './state';
import { blockDistance, breakBlocks, supportOf } from './terrain';
import {
  BLAST_CORE, BLAST_RADIUS, BREAK_REACH, HIT_LIFT, HITS, HOOK_BREAK, SELF_BLAST,
} from './tuning';
import type { Seat, WeaponId } from './types';

/** How long a push can earn a knockout. */
const CREDIT_TICKS = 240;

export function influence(round: State, victim: Body, by: Seat, how: Influence['how'], strength: number): void {
  if (by !== victim.seat) victim.influences.push({ by, how, strength, tick: round.tick });
}

/** Drop pushes that are too old to matter, or that the victim has clearly shrugged off. */
export function forgetInfluences(round: State): void {
  for (const player of round.players) {
    player.footing = player.grounded ? player.footing + 1 : 0;
    player.influences = player.footing >= 30 ? []
      : player.influences.filter(({ tick }) => round.tick - tick < CREDIT_TICKS);
  }
}

/** Who gets the knockout: the hook holding them now, else the strongest push, fading with age. */
export function creditFor(round: State, victim: Body): { by: Seat; how: Influence['how'] } | undefined {
  if (victim.heldBy !== undefined) return { by: victim.heldBy, how: 'hook' };
  const weight = ({ strength, tick }: Influence) => strength * (1 - (round.tick - tick) / (CREDIT_TICKS * 1.5));
  // On a dead heat the later one wins; two on the same tick stay in the order they landed.
  const [best] = [...victim.influences].sort((a, b) => weight(b) - weight(a) || b.tick - a.tick);
  return best && { by: best.by, how: best.how };
}

/** The speed and wobble one full-strength hit adds. */
export function hitPower(weapon: WeaponId, wobble: number): number {
  return HITS[weapon].base + HITS[weapon].gain * wobble;
}

export function blastFalloff(distance: number, radius = BLAST_RADIUS): number {
  return clamp((radius - distance) / (radius - BLAST_CORE), 0, 1);
}

/** A rival's hit: throws harder the wobblier the victim, and leaves them wobblier. */
export function hit(round: State, victim: Body, by: Seat, weapon: WeaponId, direction: Vec2, strength: number): void {
  const power = hitPower(weapon, victim.wobble) * strength;
  // Straight down stays straight down; anything sideways gets lifted off the floor.
  const lifted = normalizeOrZero({ x: direction.x, y: direction.y - HIT_LIFT * Math.abs(direction.x) });
  applyImpulse(victim, scale(lifted, power));
  victim.wobble += HITS[weapon].wobble * (0.35 + 0.65 * strength);
  victim.hitAt = round.tick;
  victim.footing = 0;
  stagger(victim, power);
  if (power >= HOOK_BREAK) dropHook(round, victim);
  influence(round, victim, by, 'blast', power);
  emit(round, { type: 'hit', seat: victim.seat, by, power, wobble: victim.wobble, weapon });
}

/** Your own blast: always the same push, with full control. */
export function selfPush(round: State, player: Body, weapon: WeaponId, delta: Vec2): void {
  applyImpulse(player, delta);
  emit(round, { type: 'hit', seat: player.seat, by: player.seat, power: length(delta), wobble: player.wobble, weapon });
}

export function explode(round: State, center: Vec2, owner: Seat, weapon: WeaponId): void {
  const position = { ...center };
  emit(round, { type: 'blast', position, radius: BLAST_RADIUS, weapon, owner });
  for (const player of alive(round)) {
    const offset = sub(player.position, position);
    const strength = blastFalloff(length(offset));
    if (!strength) continue;
    const direction = length(offset) > 0 ? normalizeOrZero(offset) : { x: 0, y: -1 };
    if (player.seat === owner) selfPush(round, player, weapon, scale(direction, SELF_BLAST * strength));
    else if (round.setup.event !== 'volley') hit(round, player, owner, weapon, direction, strength);
  }
  smashBall(round, position, owner);
  for (const pendulum of round.pendulums) {
    const block = round.blocks.find(({ id }) => id === pendulum.block)!;
    const offset = sub({ x: block.x + block.width / 2, y: block.y + block.height / 2 }, position);
    const strength = blastFalloff(length(offset) - block.width / 2);
    if (!strength) continue;
    const along = normalizeOrZero(offset).x * Math.cos(pendulum.angle);
    pendulum.spin += along * strength * 900 / pendulum.length;
    pendulum.pushedBy = { by: owner, tick: round.tick };
  }

  const broken = round.blocks.filter(block => block.kind === 'brittle' && !block.broken && blockDistance(block, position) < BREAK_REACH);
  if (!broken.length) return;
  const standing = alive(round).filter(player => broken.includes(supportOf(round, player.position, 6)!));
  breakBlocks(round, broken, position);
  for (const player of standing) {
    if (!supportOf(round, player.position, 6)) influence(round, player, owner, 'floor', 420);
  }
}
