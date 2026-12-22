import type { Grade, LevelKind, LevelResult } from '../heist-types';

const CHAIN_GOAL: Readonly<Record<LevelKind, number>> = { vault: 8, boss: 5, rush: 20, training: 3 };

export const BONUS = { time: 50, perSecondUnderPar: 2, untouched: 75, perChainKill: 5 } as const;

/** What a level is graded on, as a checklist for the results screen. */
export interface ClearGoal {
  readonly id: 'time' | 'untouched' | 'chain';
  readonly text: string;
  readonly met: boolean;
  /** Bonus loot, before the loot multiplier. */
  readonly loot: number;
}

type Played = Pick<LevelResult, 'kind' | 'outcome' | 'seconds' | 'parSeconds' | 'bestChain' | 'hits'>;

/** Rush has no par: lasting until the clock runs out counts instead. */
export function clearGoals(level: Played): readonly ClearGoal[] {
  const alive = level.outcome !== 'died';
  const rush = level.kind === 'rush';
  const fast = alive && (rush || level.seconds <= level.parSeconds);
  const untouched = alive && level.hits === 0;
  const chain = alive && level.bestChain >= CHAIN_GOAL[level.kind];
  const secondsUnder = rush ? 0 : Math.floor(level.parSeconds - level.seconds);
  return [
    {
      id: 'time', met: fast,
      text: rush ? 'Survive until time runs out' : `Finish within ${Math.floor(level.parSeconds)} seconds`,
      loot: fast ? BONUS.time + BONUS.perSecondUnderPar * secondsUnder : 0,
    },
    { id: 'untouched', met: untouched, text: 'Take no hits', loot: untouched ? BONUS.untouched : 0 },
    {
      id: 'chain', met: chain, text: `Chain ${CHAIN_GOAL[level.kind]} kills`,
      loot: chain ? BONUS.perChainKill * level.bestChain : 0,
    },
  ];
}

/** Shown to the player; `gradeFor` follows it word for word. */
export const GRADE_RULES: Readonly<Record<Grade, string>> = {
  S: 'All three goals',
  A: 'The time goal',
  B: 'Too slow, but another goal met',
  C: 'No goals met',
};

export function gradeFor(level: Played): Grade {
  const goals = clearGoals(level);
  if (goals.every(({ met }) => met)) return 'S';
  if (goals.some(({ id, met }) => id === 'time' && met)) return 'A';
  return goals.some(({ met }) => met) ? 'B' : 'C';
}
