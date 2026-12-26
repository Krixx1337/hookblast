import { it } from 'vitest';
import { ARENAS } from './arenas';
import { compare } from './moved';
import type { ArenaId } from './types';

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
 * fast rival to a spot past the end of the floor. The frost around Blocker's rooms goes on for 60 tiles past the map. When another map starts to fail near a side, it belongs here too.
 */
const MORE_ROOM: Partial<Record<ArenaId, readonly number[]>> = { river: [150, 300], canvas: [100, 200], gallery: [100, 200], blocker: [100, 200], lanterns: [100, 200], coldstore: [100, 200] };

/** Bots stand and shoot by where the goals and the sides of the court are, and those did move. Here hands on buttons have to do. */
const BY_THE_SIDES = ['football', 'volley'];
/** No boomerangs: one that comes straight back circles its owner either way round, and only the last digit says which. */
const CRATES = { pool: ['hammer', { weapon: 'laser', mod: 'freeze' }] } as const;

it.each([...ARENAS])('$id plays exactly the same further along a wider map', arena => {
  compare(arena, { way: 'along', room: MORE_ROOM[arena.id] ?? ROOM, byHand: BY_THE_SIDES.includes(arena.event), ...(arena.event === 'dry' && { crates: CRATES }) });
}, 20_000);
