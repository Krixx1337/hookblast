import type { GameMode, Grade, Outcome, RelicId } from '../heist-types';
import { PLAYER_COLORS, PLAYER_TRAILS } from './cosmetics';
import { dayNumber } from './daily';
import { clampHeat, MAX_HEAT } from './heat';
import { RELICS } from './relics';
import type { Run } from './run';
import { available, settleUnlocks, UNLOCKS, type Unlock } from './unlocks';

export const PROFILE_VERSION = 1;
export const DAILY_HISTORY = 60;

export interface ModeBests {
  runs: number;
  score: number;
  /** Fastest win. Unset for rush, where longer is better. */
  clearSeconds?: number;
  chain: number;
  topSpeed: number;
  /** Wins at heat 0 to 5. */
  winsByHeat: number[];
}

export interface DailyEntry {
  date: string;
  /** Best of the day. The other fields belong to that attempt. */
  score: number;
  won: boolean;
  grades: Grade[];
  attempts: number;
}

export interface Totals {
  runs: number;
  wins: number;
  deaths: number;
  /** Vaults escaped and wardens beaten. */
  levelsCleared: number;
  untouchedLevels: number;
  sGrades: number;
  kills: number;
  slamKills: number;
  throwKills: number;
  blastKills: number;
  loot: number;
  seconds: number;
}

/** What the player picked on the start screen. Always something they own. */
export interface Loadout {
  weapon: string;
  heat: number;
  color: string;
  trail: string;
}

/** Plain JSON. Treat as read-only: every function here returns a new one. */
export interface Profile {
  version: number;
  bests: Record<GameMode, ModeBests>;
  totals: Totals;
  daily: { history: DailyEntry[]; streak: number; bestStreak: number; lastDate?: string };
  seenRelics: RelicId[];
  trainingDone: boolean;
  unlocked: string[];
  loadout: Loadout;
}

export interface ProfileRecord {
  readonly kind: 'score' | 'time' | 'chain' | 'speed';
  readonly value: number;
  /** Unset the first time. */
  readonly previous?: number;
}

export interface RecordedRun {
  readonly profile: Profile;
  readonly unlocked: readonly Unlock[];
  readonly records: readonly ProfileRecord[];
}

const GRADES: readonly Grade[] = ['S', 'A', 'B', 'C'];

function newBests(): ModeBests {
  return { runs: 0, score: 0, chain: 0, topSpeed: 0, winsByHeat: Array<number>(MAX_HEAT + 1).fill(0) };
}

export function newProfile(): Profile {
  return {
    version: PROFILE_VERSION,
    bests: { heist: newBests(), daily: newBests(), rush: newBests(), training: newBests() },
    totals: {
      runs: 0, wins: 0, deaths: 0, levelsCleared: 0, untouchedLevels: 0, sGrades: 0,
      kills: 0, slamKills: 0, throwKills: 0, blastKills: 0, loot: 0, seconds: 0,
    },
    daily: { history: [], streak: 0, bestStreak: 0 },
    seenRelics: [],
    trainingDone: false,
    unlocked: [],
    loadout: { weapon: 'grenade', heat: 0, color: PLAYER_COLORS[0].id, trail: PLAYER_TRAILS[0].id },
  };
}

// Reading saves

type Fields = Readonly<Record<string, unknown>>;

function fields(value: unknown): Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Fields : {};
}

function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

function amount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

function known(value: unknown, ids: readonly string[]): string[] {
  const found = new Set(list(value));
  return ids.filter((id) => found.has(id));
}

function parseBests(value: unknown): ModeBests {
  const saved = fields(value);
  const wins = list(saved.winsByHeat);
  const clearSeconds = amount(saved.clearSeconds);
  return {
    runs: amount(saved.runs),
    score: amount(saved.score),
    ...(clearSeconds > 0 && { clearSeconds }),
    chain: amount(saved.chain),
    topSpeed: amount(saved.topSpeed),
    winsByHeat: newBests().winsByHeat.map((_, heat) => amount(wins[heat])),
  };
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && dayNumber(value) !== undefined;
}

function parseHistory(value: unknown): DailyEntry[] {
  const byDate = new Map<string, DailyEntry>();
  for (const item of list(value)) {
    const saved = fields(item);
    if (!isDate(saved.date)) continue;
    byDate.set(saved.date, {
      date: saved.date,
      score: amount(saved.score),
      won: saved.won === true,
      grades: list(saved.grades).filter((grade): grade is Grade => GRADES.includes(grade as Grade)),
      attempts: Math.max(1, amount(saved.attempts)),
    });
  }
  return latest([...byDate.values()]);
}

function latest(history: readonly DailyEntry[]): DailyEntry[] {
  return [...history].sort((first, second) => (first.date < second.date ? -1 : 1)).slice(-DAILY_HISTORY);
}

/** Reads any save, parsed or as text. Every field that makes no sense falls back to a new profile's. */
export function parseProfile(saved: unknown): Profile {
  let value = saved;
  if (typeof saved === 'string') {
    try {
      value = JSON.parse(saved);
    } catch {
      return newProfile();
    }
  }
  const root = fields(value);
  const bests = fields(root.bests);
  const totals = fields(root.totals);
  const daily = fields(root.daily);
  const streak = isDate(daily.lastDate) ? amount(daily.streak) : 0;
  const fresh = newProfile();
  const profile: Profile = {
    version: PROFILE_VERSION,
    bests: {
      heist: parseBests(bests.heist), daily: parseBests(bests.daily),
      rush: parseBests(bests.rush), training: parseBests(bests.training),
    },
    totals: Object.fromEntries(
      Object.keys(fresh.totals).map((key) => [key, amount(totals[key])]),
    ) as unknown as Totals,
    daily: {
      history: parseHistory(daily.history),
      streak,
      bestStreak: Math.max(streak, amount(daily.bestStreak)),
      ...(isDate(daily.lastDate) && { lastDate: daily.lastDate }),
    },
    seenRelics: known(root.seenRelics, RELICS.map(({ id }) => id)),
    trainingDone: root.trainingDone === true,
    unlocked: known(root.unlocked, UNLOCKS.map(({ id }) => id)),
    loadout: fresh.loadout,
  };
  // Goals already reached count even if the list of unlocks was lost or has grown since.
  const settled = settleUnlocks(profile).profile;
  const loadout = fields(root.loadout);
  return setLoadout(settled, {
    weapon: loadout.weapon as string, heat: loadout.heat as number,
    color: loadout.color as string, trail: loadout.trail as string,
  });
}

/** Changes the picks that are valid and owned, and keeps the rest. */
export function setLoadout(profile: Profile, picks: Partial<Loadout>): Profile {
  const { weapon, heat, color, trail } = picks;
  const own = available(profile);
  const loadout = { ...profile.loadout };
  if (own.weapons.some((id) => id === weapon)) loadout.weapon = weapon as string;
  if (Number.isInteger(heat) && (heat as number) >= 0 && (heat as number) <= own.maxHeat) loadout.heat = heat as number;
  if (own.colors.some(({ id }) => id === color)) loadout.color = color as string;
  if (own.trails.some(({ id }) => id === trail)) loadout.trail = trail as string;
  return { ...profile, loadout };
}

// Recording runs

type Finished = Pick<Run, 'options' | 'phase' | 'results' | 'world' | 'score' | 'scoreMultiplier' | 'killsBySource' | 'seenRelics'>;

interface Played {
  readonly outcome?: Outcome;
  readonly seconds: number;
  readonly kills: number;
  readonly bestChain: number;
  readonly topSpeed: number;
}

/** The levels of a run, with the one it was abandoned in last. */
function playedLevels({ phase, results, world: { state, stats } }: Finished): readonly Played[] {
  if (phase !== 'level') return results;
  return [...results, { seconds: state.time, kills: stats.kills, bestChain: stats.bestChain, topSpeed: stats.topSpeed }];
}

/**
 * Adds a won, lost or abandoned run. Call it once per run. For dailies pass the day it was started.
 * A run without any input changes nothing.
 */
export function recordRun(profile: Profile, run: Finished, dateKey?: string): RecordedRun {
  const levels = playedLevels(run);
  const seconds = levels.reduce((sum, level) => sum + level.seconds, 0);
  if (seconds === 0) return { profile, unlocked: [], records: [] };

  const { mode, heat } = run.options;
  const won = run.phase === 'won';
  const heist = mode === 'heist' || mode === 'daily';
  // Loot from the level it was abandoned in isn't in the score yet.
  const carried = run.phase === 'level' ? Math.round(run.world.state.loot * run.scoreMultiplier) : 0;
  const score = run.score + carried;
  const chain = Math.max(...levels.map((level) => level.bestChain));
  const topSpeed = Math.max(...levels.map((level) => level.topSpeed));

  const before = profile.bests[mode];
  const records: ProfileRecord[] = [];
  const beat = (kind: ProfileRecord['kind'], value: number, previous: number): void => {
    if (value > previous) records.push({ kind, value, ...(previous > 0 && { previous }) });
  };
  beat('score', score, before.score);
  beat('chain', chain, before.chain);
  beat('speed', topSpeed, before.topSpeed);
  const timed = won && mode !== 'rush';
  if (timed && seconds < (before.clearSeconds ?? Infinity)) {
    records.push({ kind: 'time', value: seconds, previous: before.clearSeconds });
  }

  const { totals } = profile;
  const cleared = run.results.filter(({ kind, outcome }) => (kind === 'vault' || kind === 'boss') && outcome === 'escaped');
  const sources = run.killsBySource;
  const updated: Profile = {
    ...profile,
    bests: {
      ...profile.bests,
      [mode]: {
        runs: before.runs + 1,
        score: Math.max(before.score, score),
        ...((timed || before.clearSeconds !== undefined) && {
          clearSeconds: timed ? Math.min(before.clearSeconds ?? Infinity, seconds) : before.clearSeconds,
        }),
        chain: Math.max(before.chain, chain),
        topSpeed: Math.max(before.topSpeed, topSpeed),
        winsByHeat: before.winsByHeat.map((wins, index) => wins + (won && index === clampHeat(heat) ? 1 : 0)),
      },
    },
    totals: {
      runs: totals.runs + 1,
      wins: totals.wins + (won && heist ? 1 : 0),
      deaths: totals.deaths + (run.phase === 'lost' ? 1 : 0),
      levelsCleared: totals.levelsCleared + cleared.length,
      untouchedLevels: totals.untouchedLevels + cleared.filter(({ hits }) => hits === 0).length,
      sGrades: totals.sGrades + cleared.filter(({ grade }) => grade === 'S').length,
      kills: totals.kills + levels.reduce((sum, level) => sum + level.kills, 0),
      slamKills: totals.slamKills + sources.slam,
      throwKills: totals.throwKills + sources.throw,
      blastKills: totals.blastKills + sources.blast,
      loot: totals.loot + score,
      seconds: totals.seconds + seconds,
    },
    daily: mode === 'daily' && dateKey !== undefined ? recordDaily(profile, run, score, dateKey) : profile.daily,
    seenRelics: known([...profile.seenRelics, ...run.seenRelics], RELICS.map(({ id }) => id)),
    trainingDone: profile.trainingDone || (mode === 'training' && won),
  };
  return { ...settleUnlocks(updated), records };
}

function recordDaily({ daily }: Profile, run: Finished, score: number, date: string): Profile['daily'] {
  const today = dayNumber(date);
  if (today === undefined) return daily;
  const earlier = daily.history.find((entry) => entry.date === date);
  const attempts = (earlier?.attempts ?? 0) + 1;
  const entry: DailyEntry = earlier && earlier.score >= score
    ? { ...earlier, attempts }
    : { date, score, won: run.phase === 'won', grades: run.results.map(({ grade }) => grade), attempts };
  const history = latest([...daily.history.filter((other) => other !== earlier), entry]);

  const last = daily.lastDate === undefined ? undefined : dayNumber(daily.lastDate);
  // The same day again, or a clock set back: the streak stays as it is.
  if (last !== undefined && today <= last) return { ...daily, history };
  const streak = last === today - 1 ? daily.streak + 1 : 1;
  return { history, streak, bestStreak: Math.max(daily.bestStreak, streak), lastDate: date };
}

/** Days in a row up to `today`. Still alive if today's daily hasn't been played yet. */
export function dailyStreak({ daily }: Profile, today: string): number {
  const last = daily.lastDate === undefined ? undefined : dayNumber(daily.lastDate);
  const now = dayNumber(today);
  return last !== undefined && now !== undefined && now - last <= 1 ? daily.streak : 0;
}
