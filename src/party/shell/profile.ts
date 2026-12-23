import type { Difficulty } from '../sim/types';
import type { MatchMode, Turns } from './match';

export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'];

const COUNTS = ['matches', 'wins', 'rounds', 'roundWins', 'knockouts', 'splashes', 'streak', 'bestStreak'] as const;
/** Solo Quick Play and single events, all time. `streak` is matches won in a row. */
export type Stats = Record<(typeof COUNTS)[number], number>;

export interface Profile {
  difficulty: Difficulty;
  /** Gummy by player number, so couch regulars keep theirs. */
  gummies: string[];
  /** Hints that did their job. */
  hints: string[];
  /** Modes and maps still to come, so a new match brings what the last one didn't. */
  turns: Turns;
  stats: Stats;
}

const strings = (raw: unknown): string[] =>
  (Array.isArray(raw) ? raw.filter((entry): entry is string => typeof entry === 'string') : []);

export function parseProfile(raw: unknown): Profile {
  const saved = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof Profile, unknown>>;
  const counts = (typeof saved.stats === 'object' && saved.stats !== null ? saved.stats : {}) as Record<string, unknown>;
  const stats = Object.fromEntries(COUNTS.map((key) => {
    const value = counts[key];
    return [key, typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0];
  })) as Stats;
  const turns = typeof saved.turns === 'object' && saved.turns !== null ? saved.turns : {};
  return {
    difficulty: DIFFICULTIES.find((difficulty) => difficulty === saved.difficulty) ?? 'normal',
    gummies: strings(saved.gummies), hints: [...new Set(strings(saved.hints))], stats,
    turns: Object.fromEntries(Object.entries(turns).map(([mode, queue]) => [mode as MatchMode, strings(queue)])),
  };
}

export function countMatch(stats: Stats, won: boolean): void {
  stats.matches += 1;
  if (won) stats.wins += 1;
  stats.streak = won ? stats.streak + 1 : 0;
  stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
}
