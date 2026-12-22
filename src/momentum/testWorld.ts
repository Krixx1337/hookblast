import { WEAPONS, type Body, type PlayerState, type RoomWorld, type Shell, type WeaponId } from '@hookblast/momentum';

/** Bare mutable world for unit tests of the presentation logic. */
export function createTestWorld(): Omit<RoomWorld, 'player' | 'bodies' | 'shells' | 'stats'> & {
  player: PlayerState; bodies: Body[]; shells: Shell[]; stats: { -readonly [K in keyof RoomWorld['stats']]: number };
} {
  return {
    room: {
      name: 'test', width: 3000, height: 1500, fallY: 1700, solids: [],
      playerSpawn: { x: 0, y: 0 }, droneSpawns: [], bruiserSpawns: [], crateSpawns: [],
    },
    tick: 0,
    player: {
      position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, aim: { x: 1, y: 0 }, grounded: false,
      weapon: WEAPONS[0].id,
      reload: Object.fromEntries(WEAPONS.map(({ id }) => [id, 1])) as Record<WeaponId, number>,
      hook: { phase: 'idle', position: { x: 0, y: 0 } },
      slamming: false, airTime: 0, alive: true,
    },
    bodies: [],
    shells: [],
    vortices: [],
    stats: { chain: 0, bestChain: 0, kills: 0, topSpeed: 0, longestAirTime: 0 },
    previewHook: () => undefined,
    step: () => [],
  };
}

export function createTestBody(id: number, x: number, y: number): Body {
  return {
    id, kind: 'drone', radius: 18, mass: 0.5, maxHealth: 50, position: { x, y }, velocity: { x: 0, y: 0 },
    health: 50, held: false, owned: 0, phase: 'idle', phaseProgress: 0, facing: 1,
  };
}
