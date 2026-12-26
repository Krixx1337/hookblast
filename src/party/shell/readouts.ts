import { emptyHanded } from '../render/weapons';
import { tideRises } from '../sim/events/dry';
import { awayOf, frostRises } from '../sim/ice';
import { catchesOf, finalCatch } from '../sim/queries';
import { borrowed, hasWeapon, sameKit, tallyOf, type Goal } from '../sim/rules';
import { TICK_RATE } from '../sim/tuning';
import type { Kit, Player, Round, Seat } from '../sim/types';

/**
 * What the HUD says about a round: plain data, and `Hud` draws it. It asks what is in the round and never which mode it is,
 * so a new mix of pieces needs nothing here. Only the ball games, which still end themselves, have words of their own for that.
 * Whatever is missing has nothing to say, and all of it can show at once.
 */
export interface Readouts {
  clock?: { text: string; hurry: boolean };
  /** One number for each team. */
  score?: readonly [number, number];
  /** By seat, where everybody counts for themselves. */
  counts?: readonly { count: number; leads: boolean }[];
  /** By seat: how much of the whole is theirs, 0 to 1, and what to write on it. */
  shares?: readonly { part: number; text: string; leads: boolean }[];
  bomb?: { holder: Seat; seconds: number; hurry: boolean };
  rising?: 'water' | 'frost';
}

/** How to show what a goal counts. zCatch does it with faces on the badges. */
const SHOWN: Readonly<Record<Goal['counts'], 'number' | 'share' | undefined>> = {
  nothing: undefined, goals: 'number', splashes: 'number', held: undefined, paint: 'share',
};

export function readoutsOf(round: Round): Readouts {
  const { bomb, clock, rules: { goal, practice, teams } } = round;
  if (practice) return {};
  const shown = SHOWN[goal.counts];
  const tally = shown ? tallyOf(round) : [];
  const most = Math.max(1, ...tally);
  return {
    ...(clock !== undefined && { clock: { text: clockText(round, clock), hurry: goal.counts === 'held' ? finalCatch(round) : clock <= 10 * TICK_RATE } }),
    ...(shown === 'number' && (teams ? { score: [tally[0], tally[2]] as const } : { counts: tally.map((count) => ({ count, leads: count === most })) })),
    ...(shown === 'share' && { shares: sharesOf(round, tally, most) }),
    ...(bomb && { bomb: { holder: bomb.holder, seconds: bomb.fuse / TICK_RATE, hurry: bomb.fuse > 0 && bomb.fuse <= 3 * TICK_RATE } }),
    ...(tideRises(round) ? { rising: 'water' as const } : frostRises(round) && { rising: 'frost' as const }),
  };
}

/** The time left, and once that is up with the round still going, what ends it. */
function clockText(round: Round, clock: number): string {
  if (clock > 0 || round.over) {
    const seconds = Math.ceil(clock / TICK_RATE);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }
  if (round.rules.goal.counts !== 'goals') return 'Next one wins!';
  if (round.setup.event === 'football') return 'Golden goal!';
  // A rally that began in time is played out, and may only make it level.
  return round.score[0] === round.score[1] ? 'Next point wins!' : 'Time’s up!';
}

/** Partners share one number, on the bigger of their two parts. */
function sharesOf({ paint, rules }: Round, tally: readonly number[], most: number): Readouts['shares'] {
  const { edges, counts } = paint!;
  return counts.map((count, seat) => {
    const speaks = !rules.teams || count > counts[seat ^ 1] || count === counts[seat ^ 1] && seat % 2 === 0;
    const percent = Math.round(tally[seat] / edges.length * 100);
    return { part: count / edges.length, text: percent < 5 || !speaks ? '' : `${percent}%`, leads: tally[seat] === most };
  });
}

/** What one player's badge says, next to the match score. */
export interface Mark {
  /** Out of play, maybe only until somebody frees them, and who did it. */
  away?: { by?: Seat };
  bomb: boolean;
  /** Rivals they hold in bubbles. */
  holds: readonly Seat[];
  /** What is in their hand, where that isn't clear anyway. `gone`: they can't use it right now. */
  kit?: Kit & { ammo?: number; spares: number; gone: boolean };
}

/** `taker` is whoever knocked them out, which the round itself doesn't keep. */
export function markOf(round: Round, player: Player, taker?: Seat): Mark {
  const { seat, caught, ice, weapon, mod, ammo, hand = 1 } = player;
  const away = awayOf(round, player);
  const finite = Number.isFinite(ammo);
  // Who holds what matters once players start with different kits.
  const varied = round.players.some(({ own }) => !sameKit(own, round.players[0].own));
  // Where hits catch, the plain weapon makes room for faces.
  const plain = round.rules.strike === 'catch' || weapon === 'grenade' && !finite;
  const shown = !player.out && hasWeapon(round, seat) && (mod || varied || borrowed(player) || !plain);
  return {
    ...(away && { away: { by: away === 'out' ? taker : away === 'caught' ? caught!.by : ice!.by } }),
    bomb: round.bomb?.holder === seat && !player.out,
    holds: catchesOf(round, seat),
    ...(shown && {
      kit: { weapon, ...(mod && { mod }), ...(finite && { ammo }), spares: weapon === 'boomerang' ? Math.max(0, hand - 1) : 0, gone: emptyHanded(round, player) || !!caught },
    }),
  };
}
