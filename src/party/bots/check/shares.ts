import type { Played } from './play';

/** A win shared by a team or in a tie counts as a part of one, so 25% is fair in every mode. */
export interface Share { bots: number; wins: number; /** No further from fair than luck explains. */ lucky: boolean }
export const percentOf = ({ bots, wins }: Pick<Share, 'bots' | 'wins'>): string => `${Math.round(100 * wins / (bots || 1))}`;

/** How often bots win, by whatever `of` says about them. Seats it says nothing about don't count, nor do rounds nobody won. */
export function shares<T>(rounds: readonly Played[], of: (round: Played, seat: number) => T | undefined): (which: (one: T) => boolean) => Share {
  const played = rounds.filter(({ winners }) => winners.length).map(round => round.names.flatMap((_, seat) => {
    const one = of(round, seat);
    return one === undefined ? [] : [{ one, win: round.winners.includes(seat) ? 1 / round.winners.length : 0 }];
  }));
  return which => {
    let [bots, wins, off, spread] = [0, 0, 0, 0];
    // Round by round: there is one win to share in each, so its bots don't win or lose on their own.
    for (const all of played) {
      const some = all.filter(({ one }) => which(one));
      const won = (group: typeof all) => group.reduce((sum, { win }) => sum + win, 0);
      const extra = all.length ? won(some) - some.length * won(all) / all.length : 0;
      bots += some.length;
      wins += won(some);
      off += extra;
      spread += extra ** 2;
    }
    return { bots, wins, lucky: Math.abs(off) <= 3 * Math.sqrt(spread) };
  };
}

/** Wins of a bot by the weapon it was dealt, best first. Only rounds where they were dealt different ones say anything. */
export function byWeapon(rounds: readonly Played[]): { weapon: string; text: string; lucky: boolean }[] {
  const mixed = rounds.filter(({ names, owns }) => new Set(owns.filter((_, seat) => names[seat] === 'bots')).size > 1);
  const share = shares(mixed, ({ names, owns }, seat) => (names[seat] === 'bots' ? owns[seat] : undefined));
  return [...new Set(mixed.flatMap(({ names, owns }) => owns.filter((_, seat) => names[seat] === 'bots')))].map(weapon => ({ weapon, ...share(own => own === weapon) }))
    .filter(({ bots }) => bots)
    .sort((a, b) => b.wins / b.bots - a.wins / a.bots || (a.weapon < b.weapon ? -1 : 1))
    .map(({ weapon, lucky, ...rest }) => ({ weapon, text: `${weapon} ${percentOf(rest)}%`, lucky }));
}
