import type { SimBody } from '../bodies';
import { descend, flood, type Flow } from '../flow';
import type { World } from '../world';
import type { EnemyContext } from './types';

/** Hunters give up on longer ways than this, px. */
const PATH_REACH = 2600;
const PATH_TICKS = 12;

/** The one view of the world that all enemies share. */
export function createEnemyContext(world: World): EnemyContext {
  let flow: Flow | undefined;
  let flowTick = -Infinity;
  const { player, mods } = world;
  return {
    player,
    get tick() { return world.tick; },
    get playerProtected() { return world.vitals.safe; },
    get bodies() { return world.bodies; },
    reaction: mods.enemyReaction,
    random: (minimum, maximum) => world.random.between(minimum, maximum),

    canSee: (from, to) => !world.grid.castSegment(from, to),
    cast: (from, to) => world.grid.castSegment(from, to)?.point,
    blocked: (position, halfSize) => world.grid.overlapsBox(position, { x: halfSize, y: halfSize }),
    pathToPlayer(from) {
      // One flood serves every enemy that asks for a while.
      if (!flow || world.tick - flowTick >= PATH_TICKS) {
        flow = flood(world.grid, Math.max(0, world.grid.indexAt(player.position)), { reach: PATH_REACH });
        flowTick = world.tick;
      }
      return descend(world.grid, flow, from, player.position);
    },

    fireBolt: (body, position, velocity) => world.hazards.fire(position, velocity, body.id),
    explode(body, { position, radius, damage, impulse, hurtsPlayer, delayTicks = 1 }) {
      const mine = body.owned > 0;
      world.blasts.later({
        position: { ...position }, radius, fullRadius: radius / 3, bodyImpulse: impulse, bodyDamage: damage,
        tileDamage: damage, playerImpulse: impulse, hostile: !mine,
        ...(mine && body.movedBy && { weapon: body.movedBy }), ...(hurtsPlayer && { hurtBy: body }),
      }, delayTicks);
    },
    breakTiles: (centre, halfSize, direction) => world.demolition.smash(centre, halfSize, direction),
    spawn(kind, position, velocity) {
      const body = world.spawn(kind, position);
      if (body && velocity) body.velocity = { ...velocity };
      return body;
    },
    hurtPlayer: (body: SimBody, cause, knock) => world.vitals.hurt(cause, knock, body),
    destroy: (body) => world.kills.kill(body, 'blast'),
    emit: (event) => world.emit(event),
  };
}
