import { forwardSpeed, scale } from '../vector';
import type { WeaponDefinition } from './types';

export const VORTEX = {
  orbSpeed: 900,
  /** Opens about 225 px ahead, inside its own radius, so it always reaches the shooter. */
  fuse: 0.25,
  radius: 320,
  seconds: 0.45,
  playerPull: 7500,
  playerSpeed: 900,
  playerLift: 480,
  bodyPull: 7000,
  bodySpeed: 1200,
  popFullRadius: 120,
  popImpulse: 500,
  popDamage: 10,
  popTileDamage: 30,
  popTileRadius: 85,
} as const;

export const vortex: WeaponDefinition = {
  id: 'vortex',
  name: 'Vortex',
  reloadTicks: 84,
  fire(context) {
    const { aim, velocity } = context.player;
    context.spawnShell({
      velocity: scale(aim, VORTEX.orbSpeed + forwardSpeed(velocity, aim)),
      gravity: 0,
      fuse: VORTEX.fuse,
    });
  },
  impact(context, shell) {
    context.openVortex({
      position: shell.position,
      radius: VORTEX.radius,
      seconds: VORTEX.seconds,
      playerPull: VORTEX.playerPull,
      playerSpeed: VORTEX.playerSpeed,
      playerLift: VORTEX.playerLift,
      bodyPull: VORTEX.bodyPull,
      bodySpeed: VORTEX.bodySpeed,
      pop: {
        radius: VORTEX.radius,
        fullRadius: VORTEX.popFullRadius,
        bodyImpulse: VORTEX.popImpulse,
        bodyDamage: VORTEX.popDamage,
        tileDamage: VORTEX.popTileDamage,
        tileRadius: VORTEX.popTileRadius,
        playerImpulse: VORTEX.popImpulse,
      },
    });
  },
};
