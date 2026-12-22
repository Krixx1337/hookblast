import type { RelicId } from '../heist-types';
import type { WeaponId } from '../types';
import { WEAPON_ORDER } from '../weapons';
import { PLAYER_COLORS, PLAYER_TRAILS, type PlayerColor, type PlayerTrail } from './cosmetics';
import { MAX_HEAT } from './heat';
import type { Profile } from './profile';
import { RELICS, type KnownRelicId } from './relics';

/** What an unlock hands over. */
export interface Reward {
  readonly weapon?: WeaponId;
  readonly relics?: readonly KnownRelicId[];
  readonly heat?: number;
  readonly color?: string;
  readonly trail?: string;
}

export interface Unlock {
  readonly id: string;
  readonly name: string;
  /** How to get it. */
  readonly how: string;
  /** What it gives, in words. */
  readonly gives: string;
  readonly reward: Reward;
  readonly goal: number;
  /** How far along, in the goal's unit. May pass it. */
  readonly count: (profile: Profile) => number;
  /** 0..1 */
  readonly progress: (profile: Profile) => number;
}

function best(profile: Profile, key: 'chain' | 'topSpeed'): number {
  return Math.max(...Object.values(profile.bests).map((bests) => bests[key]));
}

function unlock(definition: Omit<Unlock, 'progress'>): Unlock {
  const { count, goal } = definition;
  return { ...definition, progress: (profile) => Math.min(1, count(profile) / goal) };
}

function heatUnlock(heat: number): Unlock {
  const winsFrom = (counts: readonly number[]): number => counts.slice(heat - 1).reduce((sum, count) => sum + count, 0);
  return unlock({
    id: `heat-${heat}`, name: `Heat ${heat}`, gives: `Heat ${heat}`, reward: { heat }, goal: 1,
    how: heat === 1 ? 'Win a heist' : `Win a run at heat ${heat - 1}`,
    count: ({ bests }) => winsFrom(bests.heist.winsByHeat) + winsFrom(bests.daily.winsByHeat),
  });
}

export const UNLOCKS: readonly Unlock[] = [
  unlock({
    id: 'training', name: 'Trained', how: 'Finish training', gives: 'Mint player colour',
    reward: { color: 'mint' }, goal: 1, count: ({ trainingDone }) => (trainingDone ? 1 : 0),
  }),
  unlock({
    id: 'shotgun', name: 'Kick Down the Door', how: 'Escape 3 vaults', gives: 'Start with the shotgun',
    reward: { weapon: 'shotgun' }, goal: 3, count: ({ totals }) => totals.levelsCleared,
  }),
  unlock({
    id: 'comeback', name: 'Comeback Kit', how: 'Lose 3 runs', gives: 'Relics: Vampire, Second Wind, Cold Nerves',
    reward: { relics: ['vampire', 'second-wind', 'cold-nerves'] }, goal: 3, count: ({ totals }) => totals.deaths,
  }),
  unlock({
    id: 'gatling', name: 'Trigger Finger', how: 'Get 100 kills', gives: 'Start with the gatling',
    reward: { weapon: 'gatling' }, goal: 100, count: ({ totals }) => totals.kills,
  }),
  unlock({
    id: 'wrecking-crew', name: 'Wrecking Crew', how: 'Slam 40 enemies to bits', gives: 'Relics: Wrecking Ball, Battering Ram',
    reward: { relics: ['wrecking-ball', 'battering-ram'] }, goal: 40, count: ({ totals }) => totals.slamKills,
  }),
  unlock({
    id: 'bowling-league', name: 'Bowling League', how: 'Get 25 kills with thrown bodies', gives: 'Relic: Heavy Hands',
    reward: { relics: ['heavy-hands'] }, goal: 25, count: ({ totals }) => totals.throwKills,
  }),
  unlock({
    id: 'demolition', name: 'Demolition Licence', how: 'Blow up 75 enemies', gives: 'Relics: Cluster Charge, Hair Trigger',
    reward: { relics: ['cluster-charge', 'hair-trigger'] }, goal: 75, count: ({ totals }) => totals.blastKills,
  }),
  unlock({
    id: 'vortex', name: 'Gravity Well', how: 'Chain 12 kills', gives: 'Start with the vortex, and the relic Event Horizon',
    reward: { weapon: 'vortex', relics: ['event-horizon'] }, goal: 12, count: (profile) => best(profile, 'chain'),
  }),
  unlock({
    id: 'high-stakes', name: 'High Stakes', how: 'Score 8,000 over all runs', gives: 'Relics: Bounty Board, Blood Money',
    reward: { relics: ['bounty-board', 'blood-money'] }, goal: 8000, count: ({ totals }) => totals.loot,
  }),
  unlock({
    id: 'terminal-velocity', name: 'Terminal Velocity', how: 'Reach a speed of 2,000', gives: 'Relics: Loose Cannon, Icarus',
    reward: { relics: ['loose-cannon', 'icarus'] }, goal: 2000, count: (profile) => best(profile, 'topSpeed'),
  }),
  unlock({
    id: 'blink', name: 'Now You See Me', how: 'Escape 3 vaults without a scratch', gives: 'Start with the blink',
    reward: { weapon: 'blink' }, goal: 3, count: ({ totals }) => totals.untouchedLevels,
  }),
  unlock({
    id: 'echo', name: 'Say That Again', how: 'Chain 25 kills', gives: 'Relic: Echo',
    reward: { relics: ['echo'] }, goal: 25, count: (profile) => best(profile, 'chain'),
  }),
  unlock({
    id: 'comet', name: 'Flawless', how: 'Earn an S grade in a heist', gives: 'Comet trail',
    reward: { trail: 'comet' }, goal: 1, count: ({ totals }) => totals.sGrades,
  }),
  unlock({
    id: 'regular', name: 'Regular', how: 'Play the daily 3 days in a row', gives: 'Violet player colour',
    reward: { color: 'violet' }, goal: 3, count: ({ daily }) => daily.bestStreak,
  }),
  unlock({
    id: 'floor-is-lava', name: 'The Floor Is Lava', how: 'Chain 30 kills in rush', gives: 'Magenta player colour',
    reward: { color: 'magenta' }, goal: 30, count: ({ bests }) => bests.rush.chain,
  }),
  unlock({
    id: 'aurora', name: 'Clean Getaway', how: 'Beat the warden 3 times', gives: 'Aurora trail',
    reward: { trail: 'aurora' }, goal: 3, count: ({ totals }) => totals.wins,
  }),
  ...Array.from({ length: MAX_HEAT }, (_, index) => heatUnlock(index + 1)),
];

/** Hands out every unlock whose goal is reached. */
export function settleUnlocks(profile: Profile): { profile: Profile; unlocked: readonly Unlock[] } {
  const unlocked = UNLOCKS.filter(({ id, progress }) => !profile.unlocked.includes(id) && progress(profile) >= 1);
  const owned = UNLOCKS.filter((entry) => profile.unlocked.includes(entry.id) || unlocked.includes(entry));
  return { profile: { ...profile, unlocked: owned.map(({ id }) => id) }, unlocked };
}

export interface Available {
  readonly weapons: readonly WeaponId[];
  /** For `RunOptions.relicPool`. */
  readonly relics: readonly RelicId[];
  readonly maxHeat: number;
  readonly colors: readonly PlayerColor[];
  readonly trails: readonly PlayerTrail[];
}

/** Everything the player owns: all that no unlock gives, plus the rewards earned. */
export function available(profile: Profile): Available {
  const locked = UNLOCKS.filter(({ id }) => !profile.unlocked.includes(id)).map(({ reward }) => reward);
  const lockedRelics = new Set<RelicId>(locked.flatMap(({ relics }) => relics ?? []));
  const lockedHeats = locked.flatMap(({ heat }) => heat ?? []);
  return {
    weapons: WEAPON_ORDER.filter((id) => !locked.some(({ weapon }) => weapon === id)),
    relics: RELICS.map(({ id }) => id).filter((id) => !lockedRelics.has(id)),
    maxHeat: Math.min(MAX_HEAT + 1, ...lockedHeats) - 1,
    colors: PLAYER_COLORS.filter(({ id }) => !locked.some(({ color }) => color === id)),
    trails: PLAYER_TRAILS.filter(({ id }) => !locked.some(({ trail }) => trail === id)),
  };
}

/** The locked unlock closest to done that has been started, for a nudge after a run. */
export function nextUnlock(profile: Profile): Unlock | undefined {
  let next: Unlock | undefined;
  for (const candidate of UNLOCKS) {
    if (profile.unlocked.includes(candidate.id)) continue;
    if (!next || candidate.progress(profile) > next.progress(profile)) next = candidate;
  }
  return next;
}
