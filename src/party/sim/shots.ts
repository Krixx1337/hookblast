import {
  add, distance, dot, nearestOn, normalizeOrZero, RectCollisionWorld, scale, stepBallistic, sub,
  type BallisticStepResult, type DynamicCircleCollider, type Vec2,
} from '@hookblast/physics';
import { stepBoomerangs } from './boomerangs';
import { explode } from './combat';
import { popBalloon } from './ducks';
import { bounceSpeed } from './hazards/bumpers';
import { effectOf } from './mods';
import { physicsAt } from './physics';
import { mates } from './rules';
import { outOfHalf } from './sides';
import { alive, emit, type State } from './state';
import { hang, haul, landSpear } from './spear';
import { blockAt, terrainOf } from './terrain';
import { BOOMERANG, DT, HURT_RADIUS, MUZZLE } from './tuning';
import type { ModId, Round, Seat, Shot } from './types';

const DISC = { speed: BOOMERANG.fast, gravity: 0, radius: BOOMERANG.radius, life: BOOMERANG.far };

/** How this kind of shot flies here. */
export const shotNumbers = (round: Round, spot: Vec2, kind: Shot['kind'], mod?: ModId): Readonly<typeof DISC> => (kind === 'boomerang' ? DISC : physicsAt(round, spot, mod)[kind]);

/** Enough for the slowest shot to leave the biggest weight. */
const ESCAPE_TICKS = 6;

/** Balloons rise through the floor, so a duck under the deck still has a shot. */
const OPEN = new RectCollisionWorld([]);

/** What leaves the hand this way. A boomerang is thrown, and ducks have no hands. */
export type Fired = 'grenade' | 'spear';
export const isFired = (kind: Shot['kind']): kind is Fired => kind === 'grenade' || kind === 'spear';

/** A grenade or a spear as it is fired: from the middle of the body, so a shot at your feet always hits the floor. */
export const grenadeFrom = (round: Round, owner: Seat, position: Vec2, aim: Vec2, mod?: ModId, kind: Fired = 'grenade'): Shot => ({
  id: -1, kind, owner, position: { ...position }, velocity: scale(normalizeOrZero(aim), physicsAt(round, position, mod)[kind].speed),
  age: 0, fresh: true, ...(effectOf(mod) === 'bounce' && { bounces: 1 }), ...(mod && { mod }),
});

/** Where a shot going this way passes nearest to the first player it hits. */
function struckOn(from: Vec2, to: Vec2, radius: number, targets: readonly DynamicCircleCollider[]): Vec2 | undefined {
  let first: Vec2 | undefined;
  for (const target of targets) {
    const nearest = nearestOn(from, to, target.position);
    if (distance(nearest, target.position) >= target.radius + radius) continue;
    if (!first || distance(from, nearest) < distance(from, first)) first = nearest;
  }
  return first;
}

/**
 * Move one shot by a tick. Returns true once it goes off, with the shot at that spot. Players are hit as in
 * Teeworlds: it goes off where this tick's path is nearest to them. On a ball it goes off where they touch.
 */
export function flyShot(round: State, shot: Shot, targets: readonly DynamicCircleCollider[]): boolean {
  const { gravity, radius, life } = shotNumbers(round, shot.position, shot.kind, shot.mod);
  // Bodies pass through weights, so a shot fired from inside one has to get out. A weight that swings
  // over a shot in flight is a hit.
  const inside = shot.age < ESCAPE_TICKS && round.pendulums.length && blockAt(round, shot.position, 'weight');
  const terrain = terrainOf(round)[inside ? 'bodies' : 'shots'];
  const world = shot.kind === 'balloon' && shot.velocity.y < 0 ? OPEN : terrain;
  const body = { position: shot.position, velocity: shot.velocity, age: shot.age * DT, lifetime: life * DT - DT / 2 };
  const falling = shot.velocity.y > 0;
  const balls = targets.filter(({ id }) => id < 0);
  let ended: Pick<BallisticStepResult, 'impact' | 'expired'> | undefined;
  if (shot.fresh) {
    // On the way to the muzzle only walls and balls count.
    const hand = { position: shot.position, velocity: scale(normalizeOrZero(shot.velocity), MUZZLE / DT), age: 0, lifetime: Infinity };
    const { impact } = stepBallistic(hand, world, { gravity: 0, dynamicCollisionRadius: radius }, DT, balls);
    body.position = hand.position;
    if (impact) ended = { impact, expired: false };
    shot.fresh = undefined;
  }
  const from = { ...body.position };
  const { impact, expired } = ended ?? stepBallistic(
    body, world, { gravity, dynamicCollisionRadius: radius, maxVelocity: physicsAt(round, shot.position).move.maxVelocity }, DT, balls,
  );
  const struck = struckOn(from, body.position, radius, targets.filter(({ id }) => id >= 0));
  shot.position = struck ?? body.position;
  shot.age += 1;
  if (struck) return true;
  if (impact?.kind === 'terrain') {
    const bumper = blockAt(round, impact.position, 'bumper');
    if (bumper) {
      bounce(shot, impact.normal);
      emit(round, { type: 'bounce', block: bumper.id, position: { ...impact.position }, strength: Math.hypot(shot.velocity.x, shot.velocity.y) });
    } else if (shot.bounces && shot.bounces > 0 && (shot.kind === 'grenade' || shot.kind === 'spear')) {
      ricochet(shot, impact.normal, shot.kind === 'spear' ? 0.88 : 0.85);
      shot.bounces -= 1;
      emit(round, { type: 'bounce', block: blockAt(round, impact.position)?.id ?? -1, position: { ...impact.position }, strength: Math.hypot(shot.velocity.x, shot.velocity.y) });
    } else {
      if (shot.kind === 'spear') shot.wall = { ...impact.normal };
      return true;
    }
  } else if (impact) return true;
  if (round.water !== undefined && falling && shot.position.y >= round.water) {
    shot.position.y = round.water;
    return true;
  }
  if (outOfHalf(round, shot.position.x, shot.owner)) return true;
  return expired;
}

function bounce(shot: Shot, normal: Vec2): void {
  const into = -dot(shot.velocity, normal);
  shot.velocity = sub(shot.velocity, scale(normal, -(into + bounceSpeed(into, 380))));
  shot.position = sub(shot.position, scale(normal, -0.6));
}

function ricochet(shot: Shot, normal: Vec2, keep: number): void {
  const reflected = sub(shot.velocity, scale(normal, 2 * dot(shot.velocity, normal)));
  shot.velocity = scale(reflected, keep);
  shot.position = add(shot.position, scale(normal, 0.6));
}

/** Everything a shot can hit. Balls have a number below zero. */
export function shotTargets(round: State): DynamicCircleCollider[] {
  const ball = round.ball && round.ball.servedAt <= round.tick ? [{ id: -1, ...round.ball }] : [];
  if (!round.rules.hurt) return ball;
  return [...alive(round).map(({ seat, position }) => ({ id: seat, position, radius: HURT_RADIUS })), ...ball];
}

export function stepShots(round: State): void {
  const targets = shotTargets(round);
  const landed = round.shots.filter(shot => shot.kind !== 'boomerang'
    && (shot.carrying ? !haul(round, shot) : shot.resting ? !hang(round, shot) : flyShot(round, shot, targets.filter(({ id }) => id !== shot.owner && !mates(round, id, shot.owner)))));
  // Only once all have flown. Or of two who shoot each other at once, the lower seat would knock the other's shot away.
  round.shots = round.shots.filter(shot => !landed.includes(shot));
  for (const shot of landed) {
    switch (shot.kind) {
      case 'balloon': popBalloon(round, shot); break;
      case 'grenade': explode(round, shot.position, shot.owner, 'grenade', undefined, normalizeOrZero(shot.velocity), shot.mod); break;
      // One that let go of somebody, or was stuck for long enough, is just gone.
      case 'spear': if (!shot.carrying && !shot.resting) landSpear(round, shot); break;
      // They never land like this: see `stepBoomerangs`.
      case 'boomerang': break;
      default: shot.kind satisfies never;
    }
  }
  stepBoomerangs(round);
}
