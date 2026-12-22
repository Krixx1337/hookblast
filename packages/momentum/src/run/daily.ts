import type { Grade, RunOptions } from '../heist-types';
import { WEAPON_ORDER } from '../weapons';
import { RELICS } from './relics';
import type { Run } from './run';
import { seedFromText } from './seeds';

export const DAILY_HEAT = 1;

/** YYYY-MM-DD in UTC, so the whole world plays the same day. */
export function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Days since 1970, or undefined for anything that isn't a real date. */
export function dayNumber(key: string): number | undefined {
  if (!/^\d{4}-\d\d-\d\d$/.test(key)) return undefined;
  const time = Date.parse(`${key}T00:00:00Z`);
  if (Number.isNaN(time) || dateKey(new Date(time)) !== key) return undefined;
  return Math.round(time / 86_400_000);
}

export function dailySeed(key: string): number {
  return seedFromText(`hookblast ${key}`);
}

/** Everyone gets every relic, unlocked or not: the daily is the same game for all. */
export function dailyOptions(key: string): RunOptions {
  const day = dayNumber(key) ?? 0;
  const weaponIndex = ((day % WEAPON_ORDER.length) + WEAPON_ORDER.length) % WEAPON_ORDER.length;
  return {
    mode: 'daily',
    seed: dailySeed(key),
    heat: DAILY_HEAT,
    startWeapon: WEAPON_ORDER[weaponIndex],
    relicPool: RELICS.map(({ id }) => id),
  };
}

const GRADE_SQUARES: Readonly<Record<Grade, string>> = { S: '🟪', A: '🟩', B: '🟨', C: '🟧' };

function grouped(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g, ',');
}

export function clock(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

type Shared = Pick<Run, 'phase' | 'results' | 'levelCount' | 'score' | 'health' | 'maxHealth'>;

/** Names no level, relic or weapon, so it spoils nothing. */
export function shareText(run: Shared, key: string): string {
  const { results, levelCount } = run;
  const row = Array.from({ length: levelCount }, (_, index) => {
    const result = results[index];
    if (!result) return '⬛';
    return result.outcome === 'died' ? '🟥' : GRADE_SQUARES[result.grade];
  }).join('');
  const cleared = results.filter(({ outcome }) => outcome !== 'died').length;
  const bestChain = Math.max(0, ...results.map((result) => result.bestChain));
  const seconds = results.reduce((sum, result) => sum + result.seconds, 0);
  const hearts = '❤️'.repeat(run.health) + '🖤'.repeat(Math.max(0, run.maxHealth - run.health));
  return [
    `Hookblast Daily ${key}`,
    `${run.phase === 'won' ? '🏆 Clean getaway' : `💥 Got to ${Math.min(cleared + 1, levelCount)}/${levelCount}`}`,
    row,
    `💎 ${grouped(run.score)}  ⛓️ ${bestChain}  ⏱️ ${clock(seconds)}`,
    hearts,
  ].join('\n');
}
