import { vec } from '@hookblast/physics';
import { think } from '../bots/index';
import { ARENAS as arenas, arenaOf } from './arenas';
import { bowl } from './combat';
import { reelCrates, stepCrates } from './crates';
import { stepDucks } from './ducks';
import { EVENTS } from './events';
import { hookBall } from './events/football';
import { tugBall } from './events/volley';
import { bouncePlayers } from './hazards/bumpers';
import { createGeyser, stepGeysers } from './hazards/geysers';
import { bumpWeights, swingWeights, weightRect } from './hazards/weights';
import { hookRivals } from './hooks';
import { movePlayers } from './motion';
import { stepShots } from './shots';
import { createBody, random, type State } from './state';
import { GRAB_GRACE_TICKS } from './tuning';
import { moveBlocks } from './terrain';
import { isTeamEvent, type ArenaId, type EventId, type Input, type Player, type Round, type RoundSetup } from './types';
import { useWeapons } from './weapons';
import { stepVortexes } from './weapons/vortex';

export type * from './types';
export * from './queries';
export * from './tuning';
export { hitPower } from './combat';

export const ARENAS: readonly { id: ArenaId; name: string; event: EventId }[] = arenas.map(({ id, name, event }) => ({ id, name, event }));

const eventOf = (round: Round) => EVENTS[round.setup.event];

export function createRound(setup: RoundSetup): Round {
  const arena = arenaOf(setup.arena);
  const round: State = {
    setup, tick: 0, startsAt: 0, players: [], blocks: [], shots: [], vortexes: [], crates: [], geysers: [],
    water: arena.water, score: [0, 0], events: [], over: false, winners: [],
    // Spread neighbouring seeds apart, or they pick the same variants.
    random: Math.imul(setup.seed + 1, 0x9e3779b1), nextId: 1, nextCrate: 0, crateSpots: [], pendulums: [], jets: [], regrow: [],
    rally: { touches: 0, stillAt: vec(), stillTicks: 0, overtime: 0, starts: [] },
  };
  const layout = arena.build(() => random(round));
  for (const place of layout.blocks) round.blocks.push({ ...place, id: round.nextId++, broken: false });
  for (const { pivot, length, angle, size } of layout.weights ?? []) {
    const id = round.nextId++;
    round.blocks.push({ kind: 'weight', id, broken: false, pivot, ...weightRect(pivot, length, angle, size) });
    round.pendulums.push({ block: id, length, angle, spin: 0, swing: Math.abs(angle) });
  }
  round.crateSpots = layout.crates ?? [];
  round.geysers = (layout.geysers ?? []).map(({ x, y, height, width }) => createGeyser(round, x, y, height, width));

  const spawns = [...layout.spawns];
  if (!isTeamEvent(setup.event) && setup.event !== 'playground') {
    for (let i = spawns.length - 1; i > 0; i--) {
      const j = Math.floor(random(round) * (i + 1));
      [spawns[i], spawns[j]] = [spawns[j], spawns[i]];
    }
  }
  round.players = setup.drivers.map((driver, seat) => createBody(seat, driver, spawns[seat]));
  round.startsAt = eventOf(round).countdown;
  // Nobody gets yanked off their feet before they can move.
  for (const player of round.players) player.immuneUntil = round.startsAt + GRAB_GRACE_TICKS;
  round.nextCrate = round.startsAt + 150 + Math.floor(random(round) * 90);
  eventOf(round).start?.(round);
  return round;
}

const waiting = (player: Player): Input => ({ move: 0, aim: player.aim, jump: false, fire: false, hook: false });

export function step(publicRound: Round, inputs: readonly (Input | undefined)[]): void {
  const round = publicRound as State;
  round.events = [];
  const decided = round.over;
  round.tick += 1;
  const arena = arenaOf(round.setup.arena);
  arena.update?.(round);
  swingWeights(round);
  moveBlocks(round);

  // Everyone decides from the same picture, before anyone acts.
  const chosen = round.players.map((player): Input => {
    const idle = waiting(player);
    const human = player.driver.kind === 'human';
    if (round.tick <= round.startsAt) return { ...idle, aim: human ? inputs[player.seat]?.aim ?? idle.aim : idle.aim };
    if (decided) {
      // Victory laps, but no more shooting. A bot keeps hanging on to what it holds.
      const input = human ? inputs[player.seat] ?? idle : { ...idle, hook: player.hook.phase === 'attached' };
      return { ...input, fire: false };
    }
    return (human ? inputs[player.seat] : think(round, player.seat)) ?? idle;
  });
  eventOf(round).prepare?.(round);
  useWeapons(round, chosen);
  const before = round.players.map(({ velocity }) => ({ ...velocity }));
  const sweeps = movePlayers(round, chosen);
  bowl(round, before);
  bouncePlayers(round, before);
  bumpWeights(round);
  reelCrates(round, sweeps);
  tugBall(round, sweeps);
  hookBall(round, sweeps);
  hookRivals(round, sweeps);
  stepGeysers(round);
  stepVortexes(round);
  stepShots(round);
  if (round.tick > round.startsAt) stepCrates(round, decided ? [] : round.crateSpots);
  stepDucks(round, chosen);
  const { judge, epilogue } = eventOf(round);
  if (decided) epilogue?.(round);
  else judge(round);
}
