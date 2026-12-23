import { add, distance, dot, length, normalizeOrZero, RectCollisionWorld, scale, stepBallistic, sub, type DynamicCircleCollider, type Vec2 } from '@hookblast/physics';
import { explode, hit } from './combat';
import { popBalloon } from './ducks';
import { bounceSpeed } from './hazards/bumpers';
import { canHurt, mates } from './rules';
import { outOfHalf } from './sides';
import { alive, emit, type State } from './state';
import { blockAt, terrainOf } from './terrain';
import { BALLOON, BOOMERANG, BODY_RADIUS, DT, GRENADE, TUNING, VORTEX } from './tuning';
import type { Shot } from './types';
import { openVortex } from './weapons/vortex';

export const SHOTS = { grenade: GRENADE, vortex: VORTEX, balloon: BALLOON, boomerang: { ...BOOMERANG, gravity: 0 } };

/** Enough for the slowest shot to leave the biggest weight. */
const ESCAPE_TICKS = 6;

/** Balloons rise through the floor, so a duck under the deck still has a shot. */
const OPEN = new RectCollisionWorld([]);

/** Move one shot by a tick. Returns true once it goes off, with the shot at that spot. */
export function flyShot(round: State, shot: Shot, targets: readonly DynamicCircleCollider[]): boolean {
  const { gravity, radius, life } = SHOTS[shot.kind];
  // Bodies pass through weights, so a shot fired from inside one has to get out. A weight that swings
  // over a shot in flight is a hit.
  const inside = shot.age < ESCAPE_TICKS && round.pendulums.length && blockAt(round, shot.position, 'weight');
  const terrain = terrainOf(round)[inside ? 'bodies' : 'shots'];
  const world = shot.kind === 'balloon' && shot.velocity.y < 0 ? OPEN : terrain;
  const body = { position: shot.position, velocity: shot.velocity, age: shot.age * DT, lifetime: life * DT - DT / 2 };
  const falling = shot.velocity.y > 0;
  const { impact, expired } = stepBallistic(
    body, world, { gravity, dynamicCollisionRadius: radius, maxVelocity: TUNING.maxVelocity }, DT, targets,
  );
  shot.position = body.position;
  shot.age += 1;
  if (impact?.kind === 'terrain') {
    const bumper = blockAt(round, impact.position, 'bumper');
    if (!bumper) return true;
    bounce(shot, impact.normal);
    emit(round, { type: 'bounce', block: bumper.id, position: { ...impact.position }, strength: Math.hypot(shot.velocity.x, shot.velocity.y) });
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

export function shotTargets(round: State): DynamicCircleCollider[] {
  const ball = round.ball && round.ball.servedAt <= round.tick ? [{ id: -1, ...round.ball }] : [];
  if (!round.rules.hurt) return ball;
  return [...alive(round).map(({ seat, position }) => ({ id: seat, position, radius: BODY_RADIUS })), ...ball];
}

export function stepShots(round: State): void {
  const targets = shotTargets(round);
  round.shots = round.shots.filter(shot => {
    if (shot.kind === 'boomerang') return stepBoomerang(round, shot);
    if (!flyShot(round, shot, targets.filter(({ id }) => id !== shot.owner && !mates(round, id, shot.owner)))) return true;
    if (shot.kind === 'vortex') openVortex(round, shot.position, shot.owner);
    else if (shot.kind === 'balloon') popBalloon(round, shot);
    else explode(round, shot.position, shot.owner, 'grenade');
    return false;
  });
}

function stepBoomerang(round: State, shot: Shot): boolean {
  const owner = round.players[shot.owner];
  if (!shot.returning) {
    if (shot.age >= BOOMERANG.turnAt) {
      shot.returning = true;
    } else if (shot.age >= BOOMERANG.turnAt - 6) {
      shot.velocity = scale(shot.velocity, 0.92);
    }
  }
  if (shot.returning && owner && !owner.out) {
    const desired = scale(normalizeOrZero(sub(owner.position, shot.position)), BOOMERANG.returnSpeed);
    shot.velocity = add(shot.velocity, scale(sub(desired, shot.velocity), 0.22));
  }

  const inside = shot.age < ESCAPE_TICKS && round.pendulums.length && blockAt(round, shot.position, 'weight');
  const world = terrainOf(round)[inside ? 'bodies' : 'shots'];
  const body = { position: shot.position, velocity: shot.velocity, age: shot.age * DT, lifetime: BOOMERANG.life * DT - DT / 2 };
  const { impact } = stepBallistic(
    body, world, { gravity: 0, dynamicCollisionRadius: BOOMERANG.radius, maxVelocity: TUNING.maxVelocity }, DT, [],
  );
  shot.position = body.position;
  shot.age += 1;

  if (impact?.kind === 'terrain') {
    const into = -dot(shot.velocity, impact.normal);
    const dampen = shot.returning ? 0.8 : 1;
    shot.velocity = scale(sub(shot.velocity, scale(impact.normal, -2 * Math.max(into, 0))), dampen);
    shot.position = add(shot.position, scale(impact.normal, 1.5));
    const bumper = blockAt(round, impact.position, 'bumper');
    if (bumper) emit(round, { type: 'bounce', block: bumper.id, position: { ...impact.position }, strength: length(shot.velocity) });
    if (!shot.returning) shot.returning = true;
  }

  if (round.water !== undefined && shot.position.y >= round.water) return false;
  if (outOfHalf(round, shot.position.x, shot.owner)) return false;

  const hitReach = BOOMERANG.radius + BODY_RADIUS;
  for (const other of alive(round)) {
    if (!canHurt(round, shot.owner, other.seat)) continue;
    if (distance(shot.position, other.position) > hitReach) continue;
    const direction = length(shot.velocity) > 1
      ? normalizeOrZero(shot.velocity)
      : normalizeOrZero(sub(other.position, shot.position));
    hit(round, other, shot.owner, 'boomerang', direction, shot.returning ? 1.85 : 0.9);
    if (shot.returning) return false;
    shot.returning = true;
    const back = owner && !owner.out ? normalizeOrZero(sub(owner.position, shot.position)) : scale(direction, -1);
    shot.velocity = scale(back, BOOMERANG.returnSpeed * 0.7);
    shot.position = sub(other.position, scale(direction, hitReach + 2));
    break;
  }

  if (shot.returning && owner && !owner.out && shot.age > 8 && distance(shot.position, owner.position) <= BOOMERANG.catchRadius) {
    return false;
  }
  return shot.age < BOOMERANG.life;
}
