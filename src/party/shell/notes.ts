import { kitOf, rulesOf, weightOf, type Changes, type Pool } from '../sim/rules';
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
  /** The rules have pools. Earlier notes had one `weapon` with a `mod`, marked `kits`, and before that weapon-wide freezing and boomerang powers. */
  pools?: true;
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
const codeOf = (rules: Record<string, unknown>): string => `{ ${Object.entries(rules).map(([key, value]) => `${key}: ${value === null ? 'undefined' : JSON.stringify(value).replaceAll(':null', ':undefined')}`).join(', ')} }`;

/** Read older rated rounds without changing the saved copy. */
function withPools(note: Note): Note {
  if (note.pools || !note.rules) return note;
  const { weapon, mod, freeze, crates, ...rules } = note.rules as Record<string, any>;
  const { by, ...ice } = freeze ?? {};
  // Before there were kits, freezing went by weapon, also for what a mode starts with and drops.
  const listed = !note.kits && Array.isArray(by);
  const frosty: unknown[] = note.kits ? [] : listed ? by : ['laser'];
  const iced = (choice: Pool[number]): Pool[number] => (frosty.includes(kitOf(choice).weapon) ? { ...kitOf(choice), mod: 'freeze' } : choice);
  const known = note.mode === 'playground' || MODES.includes(note.mode);
  const base = rulesOf(known ? { ...createMatch(note.mode, note.seed).next(), twist: note.twist } : { event: 'dry' });
  if (Object.keys(ice).length) rules.freeze = ice;

  if (weapon || mod !== undefined || listed) {
    const own = kitOf(base.loadout[0]);
    const kit = { weapon: weapon ?? own.weapon };
    const kept = mod !== undefined ? mod : note.kits && kit.weapon === own.weapon && own.mod;
    rules.loadout = [kept ? { ...kit, mod: kept } : iced(kit.weapon)];
  }
  if (crates === null) rules.crates = false;
  else if (crates) {
    const { weapons = [], powers = [], rare, ...drops } = crates;
    const pool: Pool[number][] = weapons.flatMap((choice: Pool[number]) => (choice === 'boomerang' && powers.length
      ? powers.map((power: string) => ({ weapon: 'boomerang', mod: power === 'giant' ? 'big' : power })) : [iced(choice)]));
    if (rare?.odds >= 1) pool.length = 0;
    if (rare?.odds > 0) pool.push({ ...kitOf(iced(rare)), ...(pool.length && { weight: rare.odds / (1 - rare.odds) * pool.length }) });
    // Crates used to change as a whole.
    rules.crates = { shots: null, lasts: null, ...drops, pool };
  } else if (listed && base.crates) {
    rules.crates = { pool: base.crates.pool.map(choice => {
      const { weapon: dropped } = kitOf(choice);
      return { weapon: dropped, ...(frosty.includes(dropped) && { mod: 'freeze' }), weight: weightOf(choice) };
    }) };
  }
  return { ...note, rules, pools: true };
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
      ...(rules && { rules: jsonOf(rules), pools: true }), ...(twist && { twist }), ...(variant && { variant: variant.name }),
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
    return Array.isArray(saved) ? saved.filter(isNote).map(withPools) : [];
  }
}
