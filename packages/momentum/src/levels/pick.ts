import type { Random } from '../random';

/** Undefined only for an empty list. */
export function pick<T>(random: Random, from: readonly T[]): T {
  return from[Math.floor(random.next() * from.length)];
}

export function shuffle<T>(random: Random, from: readonly T[]): T[] {
  const list = [...from];
  for (let index = list.length - 1; index > 0; index--) {
    const other = Math.floor(random.next() * (index + 1));
    [list[index], list[other]] = [list[other], list[index]];
  }
  return list;
}
