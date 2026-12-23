import type { BotId, Player, Round } from '../../sim/types';
import { mochi } from './mochi';
import { pip } from './pip';
import { taffy } from './taffy';
import { zest } from './zest';

/** What makes a bot itself. The skills are shared; these only say what it likes to do with them. */
export interface Personality {
  /** Distance it likes to fight from. */
  range: number;
  /** How hard it presses on until it is that close, 1 being normal. */
  drive: number;
  /** Pull of broad, high, quiet ground, 0–1. */
  caution: number;
  /** Pull of weapon crates, 0–1. */
  crates: number;
  /** How keen it is to hook rivals, 0–1. */
  grabs: number;
  /** Share of its shots meant for the floor instead of the body. */
  floorShots: number;
  /** Scales the pause between shots. Below 1 is trigger-happy. */
  rest: number;
  /** How keen it is on blast jumps, 0–1. */
  blasts: number;
  /** How keen it is on what a boomerang can do, 1 being normal. */
  likes: Readonly<Record<'throw' | 'slash' | 'parry' | 'curve' | 'orbit', number>>;
  /** How much it wants to go after a rival, about 0–1. */
  prey(round: Round, self: Player, rival: Player): number;
}

/** Every bot. A new one is a file here, its line, and its id in the contract. */
export const PERSONALITIES: Readonly<Record<BotId, Personality>> = { pip, zest, mochi, taffy };
