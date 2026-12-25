import type { Vec2 } from '@hookblast/physics';
import { expect } from 'vitest';
import { createRound, step } from '.';
import type { Arena, Layout, Place } from './arenas/arena';
import { addArena, masher, setup } from './fixtures';
import type { Changes } from './rules';
import type { State } from './state';
import { TICK_RATE, TILE } from './tuning';
import type { ArenaId, BotId } from './types';

/** For tests that play a map in two places, side by side. */

const BOTS: readonly BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
/** The playground never ends. */
const PLAYGROUND = 10 * TICK_RATE;

type Way = 'along' | 'down';
/** How far things end up from where they were. */
const offsetOf = (tiles: number, way: Way): Vec2 => (way === 'along' ? { x: tiles * TILE, y: 0 } : { x: 0, y: tiles * TILE });

/** The arena with this many tiles more on either side, or above it. */
function extend(arena: Arena, tiles: number, way: Way): ArenaId {
  const { cols, rows } = arena.size;
  const by = offsetOf(tiles, way);
  const move = <T extends Vec2>(spot: T): T => ({ ...spot, x: spot.x + by.x, y: spot.y + by.y });
  return addArena({
    ...arena, size: { cols: cols + by.x / TILE * 2, rows: rows + by.y / TILE }, ...(arena.water && { water: arena.water + by.y }),
    build(roll): Layout {
      const { blocks, spawns, returns, crates, geysers, areas, frost, weights } = arena.build(roll);
      return {
        // A lap goes all the way round, however wide the map is.
        blocks: blocks.map(move).map(place => (place.drift ? { ...place, drift: { ...place.drift, lap: place.drift.lap + by.x * 2 } } : place)).map(sturdy).map(place => (arena.event === 'paint' ? fill(place, by, cols * TILE) : place)),
        spawns: spawns.map(move), returns: returns?.map(move), crates: crates?.map(x => x + by.x), geysers: geysers?.map(move),
        areas: areas?.map(move), frost: frost?.map(move), weights: weights?.map(weight => ({ ...weight, pivot: move(weight.pivot) })),
      };
    },
  }, `${arena.id}+${tiles} ${way}`);
}

/**
 * Floor that drifts doesn't break here. Two planks further is exactly as far as a grenade bites, so on the river it is
 * the last digit that decides about that plank, wherever the map lies.
 */
const sturdy = (place: Place): Place => (place.velocity && place.kind === 'brittle' ? { ...place, kind: 'raft' } : place);

/** Outer walls go on to the new edges. With air behind them there would be more to paint. */
function fill(place: Place, by: Vec2, width: number): Place {
  const left = place.x === by.x ? by.x : 0;
  const right = place.x + place.width === by.x + width ? by.x : 0;
  const up = place.y === by.y ? by.y : 0;
  return { ...place, x: place.x - left, width: place.width + left + right, y: place.y - up, height: place.height + up };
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
function seen({ tick, events, players, shots, crates, ball, bomb, blocks, meteors, water, score, clock, winners }: State, by: Vec2): string {
  const moving = blocks.filter(({ velocity }) => velocity);
  const looks = players.map(({ position, velocity, aim, hook, wobble, weapon, out }) => ({ position, velocity, aim, hook, wobble, weapon, out }));
  const all = {
    tick, events, players: looks, shots, crates, ball, bomb, water: water && water - by.y, score, clock, winners, broken: blocks.flatMap(({ id, broken }) => (broken ? [id] : [])),
    spots: [...moving, ...meteors ?? []].map(({ x, y }) => ({ position: { x, y } })),
  };
  const back = (value: unknown, place: boolean): unknown => {
    if (Array.isArray(value)) return value.map(one => back(one, place));
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, place && (key === 'x' || key === 'y') ? one - by[key] : back(one, key === 'position' || key === 'points')]));
  };
  return JSON.stringify(back(all, false));
}

interface How {
  way: Way;
  /** Tiles of room on either side, or above. */
  room: readonly number[];
  crates?: Changes['crates'];
  seeds?: readonly number[];
  /** Hands on buttons instead of bots. */
  byHand?: boolean;
  /** From when on the maps can't play the same any more, asked of the first one. */
  until?(round: State): boolean;
}

/** Plays rounds on both maps side by side, and compares them after every step. Returns how many ticks that was at least. */
export function compare(arena: Arena, { way, room, crates, seeds = [0, 1], byHand = false, until = () => false }: How): number {
  const moved = room.map(tiles => extend(arena, tiles, way));
  const longest = arena.event === 'playground' ? PLAYGROUND : Infinity;
  let least = Infinity;
  for (const seed of seeds) {
    const rounds = moved.map(id => createRound({ ...setup(arena.event, id, seed), ...(crates !== undefined && { rules: { crates } }), ...(!byHand && { drivers: BOTS.map(bot => ({ kind: 'bot', bot })) }) }) as State);
    const hands = [0, 1, 2, 3].map(seat => masher(seed * 4 + seat + 1));
    while (!rounds[0].over && rounds[0].tick < longest) {
      const inputs = byHand ? hands.map(hand => hand()) : [];
      const [one, other] = rounds.map((state, i) => {
        step(state, inputs);
        const { events, players, shots, crates, ball, pendulums, meteors, rally, pitch, blocks } = state;
        roundOff({ events, players, shots, crates, ball, pendulums, meteors, rally, pitch, blocks: blocks.filter(({ velocity }) => velocity) });
        if (state.water !== undefined) state.water = round(state.water);
        return seen(state, offsetOf(room[i], way));
      });
      if (until(rounds[0])) break;
      if (one !== other) expect(JSON.parse(other), `seed ${seed}`).toEqual(JSON.parse(one));
    }
    least = Math.min(least, rounds[0].tick);
  }
  return least;
}
