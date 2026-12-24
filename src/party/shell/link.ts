import { ARENAS } from '../sim';
import { MODS } from '../sim/mods';
import { kitOf, kitProblem, over, physicsOf, problemWith, rulesOf, type Changes } from '../sim/rules';
import type { ArenaId } from '../sim/types';
import { WEAPONS } from '../sim/weapons';
import { createMatch, MODES, type MatchMode } from './match';

/** For whoever builds the game: rules as text, for `npm run bots` and for a link that starts a round. */

type Fields = Record<string, unknown>;
/** One of everything, to compare with. */
const { crates: usual, ...others } = rulesOf({ event: 'dry', twist: 'moon' });
const EXAMPLE: Fields = { ...others, mod: 'freeze', crates: { ...usual, weapons: [], rare: { weapon: 'laser', mod: 'freeze', odds: 1 }, shots: 1, lasts: 1 } };
const STRIKES: Record<ReturnType<typeof rulesOf>['strike'], true> = { throw: true, catch: true, out: true };
/** These replace the usual ones as a whole. */
const WHOLE: Record<string, readonly string[]> = { crates: ['weapons', 'most', 'first', 'gap', 'from'], spells: ['change', 'first', 'gap', 'lasts'] };

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The path to the first thing that isn't what it should be. */
function misfit(value: unknown, like: unknown, path: string): string | undefined {
  if (Array.isArray(like)) {
    const pair = typeof like[0] === 'number';
    return !Array.isArray(value) || pair && value.length !== like.length || value.some(one => like.length && typeof one !== typeof like[0]) ? path : undefined;
  }
  if (!isFields(like)) return typeof value === typeof like ? undefined : path;
  if (!isFields(value)) return path;
  // Physics know their own names: `physicsOf` checks those.
  return Object.keys(value).flatMap(key => (!Object.hasOwn(like, key) ? `${path}.${key}` : key === 'change' && isFields(value[key]) ? [] : misfit(value[key], like[key], `${path}.${key}`) ?? []))[0];
}

/** Changes to the rules, from JSON. That can't say `undefined`, so `null` does: `{"crates":null}` turns crates off. Throws when something is wrong with them. */
export function parseRules(text: string): Changes {
  const json: unknown = JSON.parse(text);
  if (!isFields(json)) throw new Error('rules look like {"weapon":"grenade"}');
  const rules: Fields = Object.fromEntries(Object.entries(json).map(([key, value]) => [key, value ?? undefined]));
  const known = [...Object.keys(EXAMPLE), 'physics'];
  const unknown = Object.keys(rules).filter(key => !known.includes(key));
  if (unknown.length) throw new Error(`no such rules: ${unknown.join(' ')}\nrules: ${known.join(' ')}`);
  for (const [key, value] of Object.entries(rules)) {
    if (value === undefined && (key in WHOLE || key === 'physics' || key === 'mod')) continue;
    const wrong = key === 'physics' ? !isFields(value) && key : misfit(value, EXAMPLE[key], key);
    if (wrong) throw new Error(`no such thing, or the wrong kind of value: ${wrong}`);
    const missing = WHOLE[key]?.filter(field => !(field in (value as Fields)));
    if (missing?.length) throw new Error(`${key} also needs: ${missing.join(' ')}`);
  }
  const { weapon, mod, strike, crates, spells } = rules as Changes;
  if (mod !== undefined && !Object.hasOwn(MODS, mod)) throw new Error(`mods: ${Object.keys(MODS).join(' ')}`);
  if (crates?.weapons.length === 0) throw new Error('crates need at least one weapon');
  if (crates?.rare && typeof crates.rare.odds !== 'number') throw new Error('rare needs odds');
  const kits = [...crates?.weapons ?? []];
  if (weapon !== undefined) kits.push({ weapon, ...(mod !== undefined && { mod }) });
  if (crates?.rare) kits.push(crates.rare);
  for (const entry of kits) {
    const kit = kitOf(entry);
    if (!kit || typeof kit.weapon !== 'string' || !Object.hasOwn(WEAPONS, kit.weapon)) throw new Error(`weapons: ${Object.keys(WEAPONS).join(' ')}`);
    if (kit !== crates?.rare && misfit(kit, { weapon: '', mod: '' }, 'kit')) throw new Error('a kit takes a weapon and an optional mod');
    const problem = kitProblem(kit);
    if (problem) throw new Error(problem);
  }
  if (strike !== undefined && !Object.hasOwn(STRIKES, strike)) throw new Error(`strike: ${Object.keys(STRIKES).join(' ')}`);
  physicsOf({ event: 'dry', rules: rules as Changes });
  if (spells) physicsOf({ event: 'dry', rules: { physics: spells.change } });
  return rules as Changes;
}

type Start = [mode: Exclude<MatchMode, 'quick'>, arena?: ArenaId, seed?: number, rules?: Changes];

/** What `/party.html?play=catch&map=range&seed=7&rules={"weapon":"grenade"}` asks for. Nothing without `play`. Throws like `parseRules`. */
export function readLink(search: string): Start | undefined {
  const asked = new URLSearchParams(search);
  const [mode, arena, seed, rules] = ['play', 'map', 'seed', 'rules'].map(key => asked.get(key) ?? undefined);
  if (mode === undefined) return undefined;
  const modes = [...MODES, 'playground'] as const;
  if (!modes.includes(mode as never)) throw new Error(`modes: ${modes.join(' ')}`);
  if (arena !== undefined && !ARENAS.some(({ id }) => id === arena)) throw new Error(`maps: ${ARENAS.map(({ id }) => id).join(' ')}`);
  if (seed !== undefined && !/^\d{1,9}$/.test(seed)) throw new Error('seed wants a whole number');
  const changes = rules === undefined ? undefined : parseRules(rules);
  if (changes) {
    const fixture = createMatch(mode as Start[0], 1).next();
    const problem = problemWith(fixture.event, over(fixture.rules, changes));
    if (problem) throw new Error(problem);
  }
  return [mode as Start[0], arena as ArenaId | undefined, seed === undefined ? undefined : Number(seed), changes];
}
