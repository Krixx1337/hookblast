import { vec } from '@hookblast/physics';
import { think } from '../bots/index';
import { ARENAS as arenas, arenaOf } from './arenas';
import { bowl } from './combat';
import { bringBack } from './comeback';
import { reelCrates, stepCrates } from './crates';
import { stepDucks } from './ducks';
import { EVENTS } from './events';
import { hookBall } from './events/football';
import { hookVolleyball } from './events/volley';
import { bouncePlayers } from './hazards/bumpers';
import { stepSprings } from './hazards/springs';
import { createGeyser, stepGeysers } from './hazards/geysers';
import { stepTimber } from './hazards/timber';
import { bumpWeights, swingWeights, weightRect } from './hazards/weights';
import { hookRivals } from './hooks';
import { isFrozen, restrain, stepIce } from './ice';
import { movePlayers } from './motion';
import { referee, startClock, stepClock } from './referee';
import { stepDrift } from './hazards/drift';
import { stepRegrow } from './regrow';
import { physicsOf, rulesOf } from './rules';
import { stepPractice } from './practice';
import { stepShots } from './shots';
import { keepSides, middleOf } from './sides';
import { carried, carry, dropLoosened } from './spear';
import { stepSpells } from './spells';
import { createBody, random, type State } from './state';
import { dropCrumbled, moveBlocks } from './terrain';
import { TILE } from './tuning';
import type { ArenaId, EventId, Input, Player, Round, RoundSetup } from './types';
import { deal, rearm, useWeapons } from './weapons';

export type * from './types';
export * from './queries';
export type { Rules } from './rules';
export * from './tuning';
export { hitPower } from './combat';
export { pickKit, startAgain } from './practice';

export const ARENAS: readonly { id: ArenaId; name: string; event: EventId; alone?: boolean }[] = arenas.map(({ id, name, event, alone }) => ({ id, name, event, alone }));

const eventOf = (round: Round) => EVENTS[round.setup.event];

export function createRound(setup: RoundSetup): Round {
  const arena = arenaOf(setup.arena);
  const rules = rulesOf(setup);
  const round: State = {
    setup, rules, size: { width: arena.size.cols * TILE, height: arena.size.rows * TILE }, physics: physicsOf(setup), tick: 0, startsAt: 0, players: [], blocks: [], shots: [], crates: [], geysers: [], areas: [], frost: [],
    water: arena.water, score: [0, 0], splashes: setup.drivers.map(() => 0), events: [], strikes: [], over: false, winners: [],
    // Spread neighbouring seeds apart, or they pick the same variants.
    random: Math.imul(setup.seed + 1, 0x9e3779b1), nextId: 1, spawns: [], returns: [], nextCrate: 0, crateSpots: [], pendulums: [], jets: [], regrow: [],
    rally: { touches: 0, crossed: 0, pace: 1, stillAt: vec(), stillTicks: 0, overtime: 0, starts: [] },
  };
  const layout = arena.build(() => random(round));
  round.mirrored = layout.mirrored;
  for (const place of layout.blocks) round.blocks.push({ ...place, id: round.nextId++, broken: false });
  for (const { pivot, length, angle, size } of layout.weights ?? []) {
    const id = round.nextId++;
    round.blocks.push({ kind: 'weight', id, broken: false, pivot, ...weightRect(pivot, length, angle, size) });
    round.pendulums.push({ block: id, length, angle, spin: 0, swing: Math.abs(angle) });
  }
  round.crateSpots = rules.crates && layout.crates || [];
  round.geysers = (layout.geysers ?? []).map(({ x, y, height, width }) => createGeyser(round, x, y, height, width));
  round.areas = (layout.areas ?? []).map(area => ({ ...area, id: round.nextId++ }));

  round.frost = (layout.frost ?? []).map(zone => ({ ...zone, id: round.nextId++ }));

  round.returns = layout.returns ?? [];
  const spawns = [...layout.spawns];
  if (rules.shuffled) {
    for (let i = spawns.length - 1; i > 0; i--) {
      const j = Math.floor(random(round) * (i + 1));
      [spawns[i], spawns[j]] = [spawns[j], spawns[i]];
    }
  }
  // Not every map was made for teams: two spots on the left first, then the right.
  const middle = middleOf(round);
  const [left, right] = [spawns.filter(({ x }) => x < middle), spawns.filter(({ x }) => x >= middle)];
  round.spawns = rules.teams ? [...left.slice(0, 2), ...right.slice(0, 2)] : spawns;
  round.players = setup.drivers.map((driver, seat) => createBody(round, seat, driver, round.spawns[seat]));
  round.startsAt = rules.practice ? 0 : eventOf(round).countdown;
  const [first, more] = rules.crates?.first ?? [0, 0];
  round.nextCrate = round.startsAt + first + Math.floor(random(round) * more);
  deal(round);
  startClock(round);
  eventOf(round).start?.(round);
  return round;
}

const waiting = (player: Player): Input => ({ move: 0, aim: player.aim, jump: false, fire: false, hook: false });

export function step(publicRound: Round, inputs: readonly (Input | undefined)[]): void {
  const round = publicRound as State;
  round.events = [];
  round.strikes = [];
  const decided = round.over;
  round.tick += 1;
  stepPractice(round);
  stepSpells(round);
  const arena = arenaOf(round.setup.arena);
  arena.update?.(round);
  stepDrift(round);
  dropLoosened(round);
  dropCrumbled(round);
  stepTimber(round);
  swingWeights(round);
  moveBlocks(round);
  stepIce(round);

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
    if (player.driver.kind === 'dummy') return idle;
    return (human ? inputs[player.seat] : think(round, player.seat)) ?? idle;
  }).map((input, seat) => restrain(round, round.players[seat], input));
  eventOf(round).prepare?.(round);
  useWeapons(round, chosen);
  // Whoever leans on the button through the 3-2-1 has to let go first.
  if (round.tick <= round.startsAt) for (const player of round.players) player.trigger = inputs[player.seat]?.fire ? 'spent' : 'up';
  // So does whoever leans on it while frozen or on a spear, or thawing would count as a press.
  round.players.forEach((player, seat) => { if (inputs[seat]?.fire && !chosen[seat].fire && (isFrozen(player) || carried(round, seat))) player.trigger = 'spent'; });
  carry(round);
  const before = round.players.map(({ velocity }) => ({ ...velocity }));
  const sweeps = movePlayers(round, chosen);
  bowl(round, before);
  bouncePlayers(round, before);
  stepSprings(round);
  bumpWeights(round);
  reelCrates(round, sweeps);
  hookVolleyball(round, sweeps);
  hookBall(round, sweeps);
  hookRivals(round, sweeps);
  stepGeysers(round);
  stepShots(round);
  if (round.tick > round.startsAt) stepCrates(round, decided ? [] : round.crateSpots);
  stepDucks(round, chosen);
  if (round.rules.halves) keepSides(round);
  if (!decided) rearm(round);
  const { judge, epilogue } = eventOf(round);
  if (decided) epilogue?.(round);
  else {
    stepClock(round);
    stepRegrow(round);
    judge(round);
  }
  if (!round.rules.deadly) bringBack(round);
  if (!decided) referee(round);
}
