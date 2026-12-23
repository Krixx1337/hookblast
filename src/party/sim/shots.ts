import { add, distance, dot, length, normalizeOrZero, RectCollisionWorld, scale, stepBallistic, sub, type DynamicCircleCollider, type Vec2 } from '@hookblast/physics';
import { explode, hit } from './combat';
import { popBalloon } from './ducks';
import { bounceSpeed } from './hazards/bumpers';
import { alive, emit, mates, type State } from './state';
import { blockAt, terrainOf } from './terrain';
import { BALLOON, BLADE, BODY_RADIUS, DT, GRENADE, TUNING, VORTEX } from './tuning';
import { WIDTH, type Shot } from './types';
import { openVortex } from './weapons/vortex';

export const SHOTS = { grenade: GRENADE, vortex: VORTEX, balloon: BALLOON, blade: { ...BLADE, gravity: 0 } };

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
  // Volley: nobody reaches over the net.
  if (round.setup.event === 'volley' && (shot.position.x - WIDTH / 2) * (shot.owner < 2 ? 1 : -1) > 0) return true;
  return expired;
}

function bounce(shot: Shot, normal: Vec2): void {
  const into = -dot(shot.velocity, normal);
  shot.velocity = sub(shot.velocity, scale(normal, -(into + bounceSpeed(into, 380))));
  shot.position = sub(shot.position, scale(normal, -0.6));
}

export function shotTargets(round: State): DynamicCircleCollider[] {
  const ball = round.ball && round.ball.servedAt <= round.tick ? [{ id: -1, ...round.ball }] : [];
  if (round.setup.event === 'volley') return ball;
  return [...alive(round).map(({ seat, position }) => ({ id: seat, position, radius: BODY_RADIUS })), ...ball];
}

export function stepShots(round: State): void {
  const targets = shotTargets(round);
  round.shots = round.shots.filter(shot => {
    if (shot.kind === 'blade') return stepBlade(round, shot);
    if (!flyShot(round, shot, targets.filter(({ id }) => id !== shot.owner && !mates(round, id, shot.owner)))) return true;
    if (shot.kind === 'vortex') openVortex(round, shot.position, shot.owner);
    else if (shot.kind === 'balloon') popBalloon(round, shot);
    else explode(round, shot.position, shot.owner, 'grenade');
    return false;
  });
}

function stepBlade(round: State, shot: Shot): boolean {
  const owner = round.players[shot.owner];
  if (!shot.returning) {
    if (shot.age >= BLADE.turnAt) {
      shot.returning = true;
    } else if (shot.age >= BLADE.turnAt - 6) {
      shot.velocity = scale(shot.velocity, 0.92);
    }
  }
  if (shot.returning && owner && !owner.out) {
    const desired = scale(normalizeOrZero(sub(owner.position, shot.position)), BLADE.returnSpeed);
    shot.velocity = add(shot.velocity, scale(sub(desired, shot.velocity), 0.22));
  }

  const inside = shot.age < ESCAPE_TICKS && round.pendulums.length && blockAt(round, shot.position, 'weight');
  const world = terrainOf(round)[inside ? 'bodies' : 'shots'];
  const body = { position: shot.position, velocity: shot.velocity, age: shot.age * DT, lifetime: BLADE.life * DT - DT / 2 };
  const { impact } = stepBallistic(
    body, world, { gravity: 0, dynamicCollisionRadius: BLADE.radius, maxVelocity: TUNING.maxVelocity }, DT, [],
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
  if (round.setup.event === 'volley' && (shot.position.x - WIDTH / 2) * (shot.owner < 2 ? 1 : -1) > 0) return false;

  const hitReach = BLADE.radius + BODY_RADIUS;
  for (const other of alive(round)) {
    if (other.seat === shot.owner) continue;
    if (distance(shot.position, other.position) > hitReach) continue;
    const direction = length(shot.velocity) > 1
      ? normalizeOrZero(shot.velocity)
      : normalizeOrZero(sub(other.position, shot.position));
    hit(round, other, shot.owner, 'blade', direction, shot.returning ? 1.85 : 0.9);
    if (shot.returning) return false;
    shot.returning = true;
    const back = owner && !owner.out ? normalizeOrZero(sub(owner.position, shot.position)) : scale(direction, -1);
    shot.velocity = scale(back, BLADE.returnSpeed * 0.7);
    shot.position = sub(other.position, scale(direction, hitReach + 2));
    break;
  }

  if (shot.returning && owner && !owner.out && shot.age > 8 && distance(shot.position, owner.position) <= BLADE.catchRadius) {
    return false;
  }
  return shot.age < BLADE.life;
}
