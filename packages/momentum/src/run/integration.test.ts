import { describe, expect, it } from 'vitest';
import { TILE, type HeistState, type LevelDefinition, type RunOptions } from '../heist-types';
import type { PlayerInput } from '../types';
import { World } from '../world';
import { createRun, dailyOptions, newProfile, recordRun, RELICS, type Run } from './index';

/** The real worlds and levels under a run. */

const OPTIONS: RunOptions = {
  mode: 'heist', seed: 11, heat: 3, startWeapon: 'grenade', relicPool: RELICS.map(({ id }) => id),
};

/** Follows the guide with everything it has. Not good, but busy. */
function pilot(run: Run, tick: number): PlayerInput {
  const { guide } = run.world;
  return {
    moveX: guide.x > 0.2 ? 1 : guide.x < -0.2 ? -1 : 0,
    aim: tick % 50 < 25 ? guide : { x: guide.x, y: guide.y - 0.7 },
    jump: tick % 24 < 4, fire: tick % 30 < 3, hook: tick % 50 < 30, aimAssist: false,
  };
}

function play(run: Run, ticks: number): string {
  let log = '';
  for (let tick = 0; tick < ticks && run.phase === 'level'; tick += 1) {
    for (const event of run.step(pilot(run, tick))) log += `${tick}${event.type} `;
  }
  const { position } = run.world.player;
  return `${log}${position.x},${position.y}`;
}

/** Ends the current level as if the player had made it out. */
function escape(run: Run): void {
  const state = run.world.state as HeistState;
  state.phase = 'finished';
  state.outcome = 'escaped';
  run.step(pilot(run, 0));
}

describe('a run on the real simulation', () => {
  it('goes through all seven levels with relics piling up', () => {
    const run = createRun(OPTIONS);
    const kinds: string[] = [];
    while (run.phase === 'level') {
      kinds.push(run.world.level.kind);
      play(run, 120);
      expect(run.phase).toBe('level');
      escape(run);
      const pick = run.draft?.offers.find(({ hearts }) => hearts === undefined);
      run.choose(pick?.id);
    }
    expect(kinds).toEqual([...Array<string>(6).fill('vault'), 'boss']);
    expect([run.phase, run.relics.length]).toEqual(['won', 6]);
    const { profile } = recordRun(newProfile(), run);
    expect(profile.unlocked).toContain('shotgun');
  });

  it.each(['rush', 'training'] as const)('%s starts and runs', (mode) => {
    const run = createRun({ ...OPTIONS, mode });
    play(run, 300);
    expect(run.world.level.kind).toBe(mode);
    expect(run.world.state.time).toBeGreaterThan(4);
  });

  it('a daily plays out the same for the same inputs, and differently the next day', () => {
    const first = play(createRun(dailyOptions('2026-03-01')), 900);
    expect(play(createRun(dailyOptions('2026-03-01')), 900)).toBe(first);
    expect(play(createRun(dailyOptions('2026-03-02')), 900)).not.toBe(first);
  });

  it('counts a thrown drone dying on a wall as a throw kill, and ignores thrown crates', () => {
    const box = (kind: 'drone' | 'crate'): LevelDefinition => {
      const columns = 24;
      const rows = 12;
      const tiles = new Uint8Array(columns * rows);
      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < columns; x += 1) {
          if (x === 0 || x === columns - 1 || y === 0 || y === rows - 1) tiles[y * columns + x] = TILE.steel;
        }
      }
      return {
        kind: 'vault', name: 'Box', theme: 'depot', columns, rows, tiles,
        playerSpawn: { x: 10 * 32, y: 10 * 32 },
        enemies: [{ kind, position: { x: 15 * 32, y: 10 * 32 } }],
        reinforcements: [], pickups: [], lasers: [], hints: [], parSeconds: 60,
      };
    };

    const throwIntoWall = (kind: 'drone' | 'crate'): Run => {
      const level = box(kind);
      const run = createRun(OPTIONS, {
        createWorld: (def, options) => new World(def, options),
        createVault: () => level,
        createBoss: () => level,
        createRush: () => level,
        createTraining: () => level,
      });
      const idle: PlayerInput = { moveX: 0, aim: { x: 1, y: 0 }, jump: false, fire: false, hook: false, aimAssist: false };
      for (let tick = 0; tick < 60 && run.world.player.hook.phase !== 'holding'; tick += 1) {
        run.step({ ...idle, hook: true });
      }
      expect(run.world.player.hook.phase).toBe('holding');
      for (let tick = 0; tick < 60; tick += 1) {
        run.step({ ...idle, aim: { x: -1, y: -0.1 }, hook: false });
      }
      return run;
    };

    const droneRun = throwIntoWall('drone');
    expect(droneRun.world.stats.kills).toBe(1);
    expect(droneRun.killsBySource.throw).toBe(1);
    expect(droneRun.killsBySource.terrain).toBe(0);

    const crateRun = throwIntoWall('crate');
    expect(crateRun.world.stats.kills).toBe(0);
    expect(crateRun.killsBySource.throw).toBe(0);
    expect(crateRun.killsBySource.terrain).toBe(0);
  });
});
