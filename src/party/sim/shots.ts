import { dot, RectCollisionWorld, scale, stepBallistic, sub, type DynamicCircleCollider, type Vec2 } from '@hookblast/physics';
import { explode } from './combat';
import { popBalloon } from './ducks';
import { bounceSpeed } from './hazards/bumpers';
import { alive, emit, type State } from './state';
import { blockAt, terrainOf } from './terrain';
import { BALLOON, BODY_RADIUS, DT, GRENADE, TUNING, VORTEX } from './tuning';
import { WIDTH, type Shot } from './types';
import { openVortex } from './weapons/vortex';

export const SHOTS = { grenade: GRENADE, vortex: VORTEX, balloon: BALLOON };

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
  if (round.ball && (shot.position.x - WIDTH / 2) * (shot.owner < 2 ? 1 : -1) > 0) return true;
  return expired;
}

function bounce(shot: Shot, normal: Vec2): void {
  const into = -dot(shot.velocity, normal);
  shot.velocity = sub(shot.velocity, scale(normal, -(into + bounceSpeed(into, 380))));
  shot.position = sub(shot.position, scale(normal, -0.6));
}

export function shotTargets(round: State): DynamicCircleCollider[] {
  if (round.ball) return round.ball.servedAt > round.tick ? [] : [{ id: -1, ...round.ball }];
  return alive(round).map(({ seat, position }) => ({ id: seat, position, radius: BODY_RADIUS }));
}

export function stepShots(round: State): void {
  const targets = shotTargets(round);
  round.shots = round.shots.filter(shot => {
    if (!flyShot(round, shot, targets.filter(({ id }) => id !== shot.owner))) return true;
    if (shot.kind === 'vortex') openVortex(round, shot.position, shot.owner);
    else if (shot.kind === 'balloon') popBalloon(round, shot);
    else explode(round, shot.position, shot.owner, 'grenade');
    return false;
  });
}
