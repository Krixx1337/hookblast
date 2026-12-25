import type { Vec2 } from '@hookblast/physics';
import { expect, it } from 'vitest';
import { createRound, step } from '.';
import { ARENAS } from './arenas';
import type { Arena, Layout, Place } from './arenas/arena';
import { addArena, masher, setup } from './fixtures';
import type { State } from './state';
import { TICK_RATE, TILE } from './tuning';
import type { ArenaId, BotId } from './types';

/**
 * Where a map lies in the world must not matter. So every arena gets a little room on both sides and then a lot, and has
 * to play exactly the same. Whatever counts on one screen is right for part of the first and for nothing on the second.
 *
 * Both sides get the same, as teams and serves go by the middle. And neither is today's map, as the sides do count for
 * something: bots keep away from them, and that is as far as rafts, splashes and crates go. Here they are out of play.
 * The [code]s of `npm run bots` say whether today's maps still play the same.
 */
const ROOM = [30, 200];
/**
 * Here something does get as far as the sides, so they are further away: rafts drift there, and on the canvas bots lead a
 * fast rival to a spot past the end of the floor. When another map starts to fail near a side, it belongs here too.
 */
const MORE_ROOM: Partial<Record<ArenaId, readonly number[]>> = { river: [150, 300], canvas: [60, 200] };

/** Bots stand and shoot by where the goals and the sides of the court are, and those did move. Here hands on buttons have to do. */
const BY_THE_SIDES = ['football', 'volley'];
const BOTS: readonly BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
const SEEDS = [0, 1];
/** No boomerangs: one that comes straight back circles its owner either way round, and only the last digit says which. */
const CRATES = { pool: ['hammer', { weapon: 'laser', mod: 'freeze' }] } as const;
/** The playground never ends. */
const PLAYGROUND = 10 * TICK_RATE;

/** The arena with this many tiles more on either side. */
function widen(arena: Arena, tiles: number): ArenaId {
  const { cols, rows } = arena.size;
  const by = tiles * TILE;
  const along = <T extends Vec2>(spot: T): T => ({ ...spot, x: spot.x + by });
  return addArena({
    ...arena, size: { cols: cols + tiles * 2, rows },
    build(roll): Layout {
      const { blocks, spawns, returns, crates, geysers, areas, frost, weights } = arena.build(roll);
      return {
        blocks: blocks.map(along).map(sturdy).map(place => (arena.event === 'paint' ? fill(place, by, cols * TILE) : place)),
        spawns: spawns.map(along), returns: returns?.map(along), crates: crates?.map(x => x + by), geysers: geysers?.map(along),
        areas: areas?.map(along), frost: frost?.map(along), weights: weights?.map(weight => ({ ...weight, pivot: along(weight.pivot) })),
      };
    },
  }, `${arena.id}+${tiles}`);
}

/**
 * Floor that drifts doesn't break here. Two planks further is exactly as far as a grenade bites, so on the river it is
 * the last digit that decides about that plank, wherever the map lies.
 */
const sturdy = (place: Place): Place => (place.velocity && place.kind === 'brittle' ? { ...place, kind: 'raft' } : place);

/** Outer walls go on to the new sides. With air behind them there would be more to paint. */
function fill(place: Place, by: number, width: number): Place {
  const left = place.x === by ? by : 0;
  const right = place.x + place.width === by + width ? by : 0;
  return { ...place, x: place.x - left, width: place.width + left + right };
}

/**
 * Further from 0 a number has fewer digits behind the point, and the smallest difference grows into another round within
 * seconds. So after every step both rounds are rounded alike, to a 256th of a pixel. That is far more than such a
 * difference, and gets rid of it before it can grow. Then not even the last digit may differ.
 */
const GRAIN = 256;
/** Halves are common here, and would go up in one round and down in the other. */
const round = (value: number): number => Math.round(value * GRAIN + 0.237) / GRAIN;

function roundOff(thing: object): void {
  for (const [key, value] of Object.entries(thing)) {
    if (typeof value === 'number') {
      if (Number.isFinite(value) && !Number.isInteger(value)) Object.assign(thing, { [key]: round(value) });
    } else if (value && typeof value === 'object') roundOff(value);
  }
}

/** All there is to see of a round, with places as they are on the map without the extra room. */
function seen({ tick, events, players, shots, crates, ball, bomb, blocks, meteors, water, score, clock, winners }: State, tiles: number): string {
  const moving = blocks.filter(({ velocity }) => velocity);
  const looks = players.map(({ position, velocity, aim, hook, wobble, weapon, out }) => ({ position, velocity, aim, hook, wobble, weapon, out }));
  const all = {
    tick, events, players: looks, shots, crates, ball, bomb, water, score, clock, winners, broken: blocks.flatMap(({ id, broken }) => (broken ? [id] : [])),
    spots: [...moving, ...meteors ?? []].map(({ x, y }) => ({ position: { x, y } })),
  };
  const back = (value: unknown, place: boolean): unknown => {
    if (Array.isArray(value)) return value.map(one => back(one, place));
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, place && key === 'x' ? one - tiles * TILE : back(one, key === 'position' || key === 'points')]));
  };
  return JSON.stringify(back(all, false));
}

it.each([...ARENAS])('$id plays exactly the same further along a wider map', arena => {
  const room = MORE_ROOM[arena.id] ?? ROOM;
  const wider = room.map(tiles => widen(arena, tiles));
  const longest = arena.event === 'playground' ? PLAYGROUND : Infinity;
  const byHand = BY_THE_SIDES.includes(arena.event);
  for (const seed of SEEDS) {
    const rounds = wider.map(id => createRound({ ...setup(arena.event, id, seed), ...(arena.event === 'dry' && { rules: { crates: CRATES } }), ...(!byHand && { drivers: BOTS.map(bot => ({ kind: 'bot', bot })) }) }) as State);
    const hands = [0, 1, 2, 3].map(seat => masher(seed * 4 + seat + 1));
    while (!rounds[0].over && rounds[0].tick < longest) {
      const inputs = byHand ? hands.map(hand => hand()) : [];
      const [one, other] = rounds.map((state, i) => {
        step(state, inputs);
        const { events, players, shots, crates, ball, pendulums, meteors, rally, pitch, blocks } = state;
        roundOff({ events, players, shots, crates, ball, pendulums, meteors, rally, pitch, blocks: blocks.filter(({ velocity }) => velocity) });
        if (state.water !== undefined) state.water = round(state.water);
        return seen(state, room[i]);
      });
      if (one !== other) expect(JSON.parse(other), `seed ${seed}`).toEqual(JSON.parse(one));
    }
  }
}, 20_000);
