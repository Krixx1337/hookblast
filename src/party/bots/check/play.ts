import { createHash } from 'node:crypto';
import { createRound, step } from '../../sim';
import type { ArenaId, BotId, Difficulty, EventId, Input, Round, RoundEvent, TwistId, WeaponId } from '../../sim/types';
import { isStuck } from '../../sim/ice';
import { TILE } from '../../sim/tuning';
import { borrowed, type Changes } from '../../sim/rules';
import { imitate, type Person } from '../people';
import { seedOf } from '../temper';
import { rolled, type Rolled } from './tempers';

/** One round to play without a screen. Seat 0 is the person, if there is one. */
export interface Fixture {
  event: EventId;
  arena: ArenaId;
  rules?: Changes;
  twist?: TwistId;
  seed: number;
  level: Difficulty;
  who: Person | 'bots';
}

export type Tally = Record<string, number>;

/** What came of it, all of it plain numbers so it can travel between processes. */
export interface Played {
  /** The map, and which layout of it, told apart by how many blocks it has. */
  map: string;
  seconds: number;
  over: boolean;
  tie: boolean;
  winners: number[];
  /** The person's, or just `bots`. */
  names: string[];
  /** What every bot had rolled. */
  tempers: (Rolled | undefined)[];
  score: [number, number];
  /** Seconds until the first one was out, and who. */
  first?: { at: number; seat: number };
  /** Seconds each seat sat out, and the longest that anybody did in one go. Caught in a bubble counts too. */
  sat: number[];
  wait: number;
  /** Everything that happened, by what it is, and by whose doing. */
  seen: Tally;
  by: Tally[];
  how: Tally;
  /** What everybody was dealt, with its modifier: `freeze laser`. */
  owns: string[];
  /** How often each weapon players were dealt did something to a rival or the ball. */
  worked: Partial<Record<WeaponId, number>>;
  /** The same for what they got out of crates. Only those that were opened. */
  gifts: Partial<Record<WeaponId, number>>;
  tricks: Tally;
  /** Share of what can break that did. */
  broken?: number;
  /** Whether somebody stood about for long. */
  stood: boolean;
  /** Where they did, as map and tile, and whether that was on a rope. */
  idled: Tally;
  ticks: number;
  /** Changes when anything at all in the round went differently. */
  print: string;
  thinking: number;
}

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
/** Longer than any round should take. */
const LONGEST = 150 * 60;
/** Standing about: this long without getting this far away. */
const STILL = { ticks: 300, radius: 60 };

export const add = (tally: Tally, key: string, by = 1): void => { tally[key] = (tally[key] ?? 0) + by; };

/** The weapon that did something to a rival or the ball, if one did. One that never does has no part in its mode. */
export function workedIn(event: RoundEvent, { players }: Pick<Round, 'players'>): WeaponId | 'balloon' | 'body' | undefined {
  if (event.type === 'hit') return event.by !== event.seat ? event.weapon : undefined;
  if (event.type === 'touch') return event.weapon;
  // These don't say with what: what the attacker was dealt is close enough.
  if (event.type === 'caught' || event.type === 'splash' && (event.how === 'cut' || event.how === 'burst') && event.by !== event.seat) return event.by === undefined ? undefined : players[event.by].own.weapon;
}

/** The person always has the first seat. */
function start({ event, arena, rules, twist, seed, level, who }: Fixture): Round {
  return createRound({
    event, arena, seed, difficulty: level, ...(rules && { rules }), twist,
    drivers: BOTS.map((bot, i) => (i === 0 && who !== 'bots' ? { kind: 'human' } : { kind: 'bot', bot })),
  });
}

export function play(fixture: Fixture): Played {
  const { who } = fixture;
  const round = start(fixture);
  const names = round.players.map((_, seat) => (seat ? 'bots' : who));
  const seen: Tally = {};
  const how: Tally = {};
  const tricks: Tally = {};
  const by: Tally[] = names.map(() => ({}));
  const note = (seat: number, key: string) => { add(seen, key); add(by[seat], key); };
  const since = () => (round.tick - round.startsAt) / 60;
  const camps = round.players.map(({ position }) => ({ at: { ...position }, since: round.startsAt }));
  const hash = createHash('sha1');
  const inputs: (Input | undefined)[] = [];
  let first: Played['first'];
  let stood = false;
  const worked: Played['worked'] = Object.fromEntries(round.players.map(({ own }) => [own.weapon, 0]));
  const gifts: Played['gifts'] = {};
  /** What everybody last had out of a crate, and until when a hit with it still counts: shots land after the kit is gone. */
  const lent: ({ weapon: WeaponId; until: number } | undefined)[] = [];
  const idled: Tally = {};
  const sat = names.map(() => 0);
  const sitting = names.map(() => 0);
  let wait = 0;
  const began = performance.now();
  while (!round.over && round.tick < LONGEST) {
    if (who !== 'bots') inputs[0] = imitate(who, round, 0);
    step(round, inputs);
    for (const player of round.players) {
      const { seat, position, out, caught } = player;
      sitting[seat] = out || caught ? sitting[seat] + 1 : 0;
      if (sitting[seat]) sat[seat] += 1 / 60;
      wait = Math.max(wait, sitting[seat] / 60);
      const camp = camps[seat];
      // Stuck in frost isn't standing about: they can't do anything.
      if (out || caught || isStuck(round, player) || Math.hypot(position.x - camp.at.x, position.y - camp.at.y) > STILL.radius) camps[seat] = { at: { ...position }, since: Math.max(round.tick, round.startsAt) };
      else if (round.tick - camp.since === STILL.ticks && (seat || who !== 'idle')) {
        stood = true;
        note(seat, 'stood about');
        add(idled, `${fixture.arena} ${round.blocks.length} at ${Math.floor(position.x / TILE)},${Math.round((position.y + 14) / TILE)}${round.players[seat].grounded ? '' : ' hanging'}`);
      }
    }
    for (const player of round.players) if (!player.out && borrowed(player)) lent[player.seat] = { weapon: player.weapon, until: round.tick + 90 };
    if (round.tick % 60 === 0) hash.update(JSON.stringify(round.players.map(({ position }) => position)));
    for (const event of round.events) {
      const weapon = workedIn(event, round) as WeaponId;
      if (worked[weapon] !== undefined) worked[weapon]++;
      const by = event.type === 'touch' ? event.seat : 'by' in event ? event.by : undefined;
      const gift = by === undefined ? undefined : lent[by];
      // Being caught or taken out doesn't say with what.
      if (weapon && gift && round.tick <= gift.until && (weapon === gift.weapon || event.type === 'caught' || event.type === 'splash')) gifts[gift.weapon] = (gifts[gift.weapon] ?? 0) + 1;
      switch (event.type) {
        case 'fire':
          note(event.seat, event.weapon);
          if (round.shots.some(({ owner, curve, age }) => owner === event.seat && curve && age <= 1)) note(event.seat, 'curved');
          break;
        case 'boomerang': note(event.seat, event.action); break;
        case 'pickup':
          gifts[event.weapon] ??= 0;
          note(event.seat, `got ${event.mod ? event.mod + ' ' : ''}${event.weapon}`);
          break;
        case 'timber': if (event.phase === 'fall') add(seen, 'felled'); break;
        case 'hook': if (event.action === 'launch') note(event.seat, 'hook'); break;
        case 'break': add(seen, 'break', event.blocks.length); break;
        case 'splash':
          add(how, event.how);
          if (event.how === 'cut') add(tricks, event.trick ?? 'plain');
          if (event.by !== undefined && event.by !== event.seat) note(event.by, event.how === 'cut' ? `cut ${event.trick ?? 'plain'}` : 'knockout');
          first ??= { at: since(), seat: event.seat };
          break;
        default: if ('seat' in event && typeof event.seat === 'number') note(event.seat, event.type); else add(seen, event.type);
      }
    }
  }
  const brittle = round.blocks.filter(({ kind }) => kind === 'brittle');
  const thinking = performance.now() - began;
  hash.update(JSON.stringify([round.tick, round.winners, round.score, seen, how, tricks, round.players.map(({ position, velocity }) => [position, velocity])]));
  return {
    map: `${fixture.arena} ${round.blocks.length}`, seconds: since(), over: round.over, names, tempers: names.map((name, seat) => (name === 'bots' ? rolled(seedOf(round, seat)) : undefined)), score: [round.score[0], round.score[1]],
    tie: round.over && round.winners.length !== (round.rules.teams ? 2 : 1), winners: [...round.winners], ...(first && { first }), sat, wait,
    seen, by, how, owns: round.players.map(({ own }) => `${own.mod ? `${own.mod} ` : ''}${own.weapon}`), worked, gifts, tricks, stood, idled, ticks: round.tick, print: hash.digest('hex').slice(0, 8), thinking,
    ...(brittle.length && { broken: brittle.filter(({ broken }) => broken).length / brittle.length }),
  };
}
