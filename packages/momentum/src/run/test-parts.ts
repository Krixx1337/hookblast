import type { HeistEvent, HeistState, LevelDefinition, LevelKind, Outcome, RunOptions, WorldOptions } from '../heist-types';
import type { HeistWorld } from '../heist-types';
import type { KillSource, PlayerInput, WeaponId } from '../types';
import { RELICS } from './relics';
import { HeistRunner, type RunParts } from './run';

/** Fakes for run tests: a level ends when the test says so. */

export const INPUT: PlayerInput = { moveX: 0, aim: { x: 1, y: 0 }, jump: false, fire: false, hook: false, aimAssist: false };
export const PAR = 60;

export interface Ending {
  outcome?: Outcome;
  seconds?: number;
  loot?: number;
  chain?: number;
  hits?: number;
  topSpeed?: number;
  health?: number;
  kills?: readonly KillSource[];
  weapons?: readonly WeaponId[];
}

interface FakeWorld {
  readonly options: WorldOptions;
  readonly level: LevelDefinition;
  state: Pick<HeistState, 'phase' | 'outcome' | 'time' | 'loot' | 'hits' | 'health' | 'maxHealth'>;
  stats: { kills: number; bestChain: number; topSpeed: number; chain: number; longestAirTime: number };
  weapons: readonly WeaponId[];
  next: HeistEvent[];
  steps: number;
  step(input: PlayerInput): HeistEvent[];
}

export interface FakeRun {
  readonly run: HeistRunner;
  readonly worlds: readonly FakeWorld[];
  readonly vaults: readonly { seed: number; depth: number; heat: number }[];
  /** Changes the current world without ending it. */
  play(ending?: Ending): FakeWorld;
  finish(ending?: Ending): HeistEvent[];
}

const HERE = { x: 0, y: 0 };

export function fakeRun(changes: Partial<RunOptions> = {}): FakeRun {
  const worlds: FakeWorld[] = [];
  const vaults: { seed: number; depth: number; heat: number }[] = [];
  const level = (kind: LevelKind): LevelDefinition => ({ kind, name: kind, parSeconds: PAR }) as LevelDefinition;
  const parts: RunParts = {
    createVault: (options) => { vaults.push(options); return level('vault'); },
    createBoss: () => level('boss'),
    createRush: () => level('rush'),
    createTraining: () => level('training'),
    createWorld(definition, options) {
      const world: FakeWorld = {
        options, level: definition, steps: 0, next: [], weapons: options.weapons,
        state: { phase: 'break-in', time: 0, loot: 0, hits: 0, health: options.health, maxHealth: options.maxHealth },
        stats: { kills: 0, bestChain: 0, topSpeed: 0, chain: 0, longestAirTime: 0 },
        step() {
          this.steps += 1;
          return this.next.splice(0);
        },
      };
      worlds.push(world);
      return world as unknown as HeistWorld;
    },
  };
  const run = new HeistRunner(
    { mode: 'heist', seed: 7, heat: 0, startWeapon: 'grenade', relicPool: RELICS.map(({ id }) => id), ...changes }, parts,
  );
  const play = (ending: Ending = {}): FakeWorld => {
    const world = worlds[worlds.length - 1];
    const kills = ending.kills ?? [];
    world.state.time = ending.seconds ?? PAR + 1;
    world.state.loot = ending.loot ?? 0;
    world.state.hits = ending.hits ?? 1;
    world.state.health = ending.health ?? world.state.health;
    world.stats.kills += kills.length;
    world.stats.bestChain = ending.chain ?? 0;
    world.stats.topSpeed = ending.topSpeed ?? 0;
    world.weapons = ending.weapons ?? world.weapons;
    world.next.push(...kills.map((source, bodyId): HeistEvent => (
      { type: 'kill', position: HERE, bodyId, kind: 'drone', source, speed: 0, chain: 1 })));
    return world;
  };
  return {
    run, worlds, vaults, play,
    finish(ending = {}) {
      const world = play(ending);
      world.state.outcome = ending.outcome ?? 'escaped';
      world.state.phase = 'finished';
      world.next.push({ type: 'finished', position: HERE, outcome: world.state.outcome });
      return run.step(INPUT);
    },
  };
}
