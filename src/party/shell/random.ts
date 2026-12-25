export type Random = () => number;

/** Seeded, so the same match can be played again. */
export function random(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x100000000;
  };
}

export function shuffled<T>(items: readonly T[], next: Random): T[] {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last -= 1) {
    const other = Math.floor(next() * (last + 1));
    [result[last], result[other]] = [result[other], result[last]];
  }
  return result;
}

/** Shuffles to try. Plenty for any mix with a good order, and over in a moment where there is none. */
const TRIES = 10000;

/** Everything once, in any order, to follow `before`. As few neighbours as possible are `alike`: none, unless too many are. A number says how bad it is. */
export function lineUp<T>(before: readonly T[], all: readonly T[], next: Random, alike: (a: T, b: T) => boolean | number): T[] {
  let best: T[] = [];
  let fewest = Infinity;
  for (let i = 0; i < TRIES && fewest; i++) {
    const order = shuffled(all, next);
    const clashes = [...before, ...order].reduce((sum, entry, at, row) => sum + (at ? Number(alike(row[at - 1], entry)) : 0), 0);
    if (clashes < fewest) [best, fewest] = [order, clashes];
  }
  return best;
}
