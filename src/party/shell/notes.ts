import type { Changes } from '../sim/rules';
import type { ArenaId, TwistId } from '../sim/types';
import type { SafeStore } from './controls/storage';
import type { Fixture, MatchMode } from './match';

/** For whoever builds the game: which rounds were fun, each with what plays it again. */

const KEY = 'hookblast-party-notes';
/** Plenty of evenings, and never too much to save. */
const MOST = 1000;

interface Note {
  good: boolean;
  mode: Exclude<MatchMode, 'quick'>;
  arena: ArenaId;
  seed: number;
  seconds: number;
  /** The fixture's rule changes. `null` is `undefined`, which JSON can't say. */
  rules?: Record<string, unknown>;
  twist?: TwistId;
  variant?: string;
  /** Points by seat when a Bounty round began. */
  standings?: readonly number[];
}

const isNote = (raw: unknown): raw is Note => {
  const { good, mode, arena, seed } = (raw ?? {}) as Partial<Note>;
  return typeof good === 'boolean' && typeof mode === 'string' && typeof arena === 'string' && typeof seed === 'number';
};

const jsonOf = (rules: Changes): Record<string, unknown> => Object.fromEntries(Object.entries(rules).map(([key, value]) => [key, value ?? null]));
const codeOf = (rules: Record<string, unknown>): string => `{ ${Object.entries(rules).map(([key, value]) => `${key}: ${value === null ? 'undefined' : JSON.stringify(value)}`).join(', ')} }`;

/** `party.start(…)` with just as much as it takes. */
function replay({ mode, arena, seed, rules, twist, standings }: Note): string {
  const parts = [`'${mode}'`, `'${arena}'`, `${seed}`, ...(rules || twist ? [rules ? codeOf(rules) : 'undefined'] : []), ...(twist ? [`'${twist}'`] : [])];
  if (twist === 'bounty' && Array.isArray(standings) && standings.every(Number.isFinite)) parts.push(JSON.stringify(standings));
  return `party.start(${parts.join(', ')})`;
}

export class Notes {
  /** The round rated last. A second thought replaces the first one. */
  private rated?: Fixture;

  constructor(private readonly store: SafeStore) {}

  /** False when it could not be saved. */
  rate(fixture: Fixture, seconds: number, good: boolean, standings?: readonly number[]): boolean {
    const { event, mix, arena, seed, rules, twist, variant } = fixture;
    const notes = this.read();
    if (this.rated === fixture) notes.pop();
    notes.push({
      good, mode: mix ?? event, arena, seed, seconds: Math.round(seconds),
      ...(rules && { rules: jsonOf(rules) }), ...(twist && { twist }), ...(variant && { variant: variant.name }),
      ...(twist === 'bounty' && standings && { standings }),
    });
    const saved = this.store.write(KEY, notes.slice(-MOST));
    if (saved) this.rated = fixture;
    return saved;
  }

  /** The good ones first, newest on top. */
  list(): string {
    const notes = this.read().reverse();
    const lines = [true, false].flatMap(good => notes.filter(note => note.good === good).map(note => {
      const variant = typeof note.variant === 'string' ? `${note.variant}  ` : '';
      return `${good ? 'good' : 'bad '} ${note.seconds}s  ${variant}${replay(note)}`;
    }));
    return lines.join('\n') || 'Nothing rated yet. Press G or B after a round.';
  }

  private read(): Note[] {
    const saved = this.store.read(KEY);
    return Array.isArray(saved) ? saved.filter(isNote) : [];
  }
}
