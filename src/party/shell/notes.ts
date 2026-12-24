import { kitOf, rulesOf, type Changes } from '../sim/rules';
import type { ArenaId, TwistId } from '../sim/types';
import type { SafeStore } from './controls/storage';
import { createMatch, MODES, type Fixture, type MatchMode } from './match';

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
  /** Earlier notes used weapon-wide freezing and boomerang powers. */
  kits?: true;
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

/** Read older rated rounds without changing the saved copy. */
function withKits(note: Note): Note {
  if (note.kits || !note.rules) return note;
  const { freeze, ...rules } = note.rules;
  let { crates } = rules;
  const { by, ...ice } = freeze as Record<string, unknown> ?? {};
  const frosty = Array.isArray(by) ? by : ['laser'];
  if (Array.isArray(by) && (note.mode === 'playground' || MODES.includes(note.mode))) {
    // The old switch also applied to the mode's starting weapon and inherited crates.
    const fixture = createMatch(note.mode, note.seed).next();
    const base = rulesOf({ ...fixture, twist: note.twist });
    rules.mod = frosty.includes(rules.weapon ?? base.weapon) ? 'freeze' : null;
    if (!('crates' in rules) && base.crates) {
      const { weapons, rare, ...drops } = base.crates;
      crates = {
        ...drops, weapons: weapons.map(entry => kitOf(entry).weapon),
        ...(rare && { rare: { weapon: rare.weapon, odds: rare.odds } }),
      };
    }
  } else if (frosty.includes(rules.weapon)) rules.mod = 'freeze';
  if (Object.keys(ice).length) rules.freeze = ice;
  if (crates && typeof crates === 'object') {
    const { weapons, powers, rare, ...drops } = crates as Record<string, unknown>;
    if (Array.isArray(weapons)) {
      drops.weapons = weapons.flatMap(weapon => {
        if (weapon === 'boomerang' && Array.isArray(powers) && powers.length) {
          return powers.map(mod => ({ weapon, mod: mod === 'giant' ? 'big' : mod }));
        }
        return [frosty.includes(weapon) ? { weapon, mod: 'freeze' } : weapon];
      });
    }
    if (rare && typeof rare === 'object' && 'weapon' in rare) drops.rare = frosty.includes(rare.weapon) ? { ...rare, mod: 'freeze' } : rare;
    rules.crates = drops;
  }
  return { ...note, rules, kits: true };
}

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
      ...(rules && { rules: jsonOf(rules), kits: true }), ...(twist && { twist }), ...(variant && { variant: variant.name }),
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
    return Array.isArray(saved) ? saved.filter(isNote).map(withKits) : [];
  }
}
