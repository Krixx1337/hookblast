import { rollOf } from '../bots/temper';
import { rulesOf, type Goal } from '../sim/rules';
import type { Contender } from './cast';
import type { Contestant, Fixture, Match } from './match';
import { NOBODY_WINS, PAINT_WINS, pick, SPLASH_WINS, TAUNTS, TEAM_WINS, YOU_WIN } from './words';

interface Headline { headline: string; line: string }

const taunt = (contenders: readonly Contender[]): string => {
  const talker = pick(contenders);
  if (talker.driver.kind !== 'bot') return '';
  const { temper } = talker.driver;
  return `${talker.look.name}: ${pick([...TAUNTS.any, ...(temper === undefined ? [] : TAUNTS[rollOf(temper).after])])}`;
};

/** How several came to win. */
const LEVEL: Readonly<Record<Goal['counts'], string>> = {
  nothing: 'went down together', goals: 'scored exactly as much', splashes: 'splashed exactly as many', held: 'held out equally well', paint: 'painted exactly as much',
};

const names = (contenders: readonly Contender[]): string => contenders.map(({ look }) => look.name).join(' & ');
const lowerYou = ({ look: { name } }: Contender): string => name === 'You' ? 'you' : name;

/** `gained` is who got a point. */
export function roundHeadline(
  cast: readonly Contender[], gained: readonly Contestant[], fixture: Fixture, bounty?: { hunter: Contestant; points: number },
): Headline {
  const { teams, goal: { counts } } = rulesOf(fixture);
  if (bounty) {
    const { hunter, points } = bounty;
    const who = lowerYou(cast[hunter]);
    if (points > 1) return { headline: 'Bounty claimed!', line: `Two points for ${who}, including the bounty.` };
    const others = gained.filter((id) => id !== hunter).map((id) => lowerYou(cast[id]));
    const roundPoint = others.length ? `Round point for ${others.join(' & ')}. ` : '';
    return { headline: 'Bounty claimed!', line: `${roundPoint}Bonus point for ${who}.` };
  }
  const winners = gained.map((id) => cast[id]);
  const alone = cast.filter(({ human }) => human !== undefined).length === 1;
  if (winners.length === 0) return { headline: pick(NOBODY_WINS), line: 'No points for anyone.' };
  const cheers = counts === 'paint' ? PAINT_WINS : counts === 'splashes' ? SPLASH_WINS : YOU_WIN;
  if (alone && gained.includes(0)) {
    const partners = winners.filter(({ human }) => human === undefined);
    if (partners.length === 0) return { headline: pick(cheers), line: 'You take the point.' };
    return teams
      ? { headline: pick(TEAM_WINS), line: `A point each for you and ${names(partners)}.` }
      : { headline: 'Photo finish!', line: `You and ${names(partners)} ${LEVEL[counts]}. A point each.` };
  }
  const verb = winners.length === 1 ? 'takes' : 'take';
  if (winners.some(({ human }) => human !== undefined)) return { headline: `${names(winners)}!`, line: pick(teams ? TEAM_WINS : cheers) };
  return { headline: `${names(winners)} ${verb} it`, line: taunt(winners) };
}

/** `streak` is matches won in a row, or 0 when nobody counts. */
export function matchHeadline(cast: readonly Contender[], champion: Contestant, { points, target }: Pick<Match, 'points' | 'target'>, streak: number): Headline {
  const winner = cast[champion];
  const runnerUp = Math.max(...points.filter((_, id) => id !== champion));
  if (winner.human === undefined) {
    const mine = points[0];
    return { headline: `${winner.look.name} rules the pool`, line: mine === target - 1 ? 'One point short. You know what to do.' : taunt([winner]) };
  }
  const score = runnerUp === 0 ? 'Not one point for the rest. Ouch.' : streak > 1 ? `That’s ${streak} in a row!` : `${points[champion]} to ${runnerUp}. Somebody get a towel.`;
  return { headline: winner.look.name === 'You' ? 'You rule the pool!' : `${winner.look.name} rules the pool!`, line: score };
}
