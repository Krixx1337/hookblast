import { ARENAS } from '../sim';
import { physicsOf, rulesOf, type Changes } from '../sim/rules';
import type { ArenaId } from '../sim/types';
import { WEAPONS } from '../sim/weapons';
import { MODES, type MatchMode } from './match';

/** For whoever builds the game: rules as text, for `npm run bots` and for a link that starts a round. */

type Fields = Record<string, unknown>;
/** One of everything, to compare with. */
const { crates: usual, ...others } = rulesOf({ event: 'dry', twist: 'moon' });
const EXAMPLE: Fields = { ...others, crates: { ...usual, powers: ['triple'], shots: 1, lasts: 1 } };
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
    if (value === undefined && (key in WHOLE || key === 'physics')) continue;
    const wrong = key === 'physics' ? !isFields(value) && key : misfit(value, EXAMPLE[key], key);
    if (wrong) throw new Error(`no such thing, or the wrong kind of value: ${wrong}`);
    const missing = WHOLE[key]?.filter(field => !(field in (value as Fields)));
    if (missing?.length) throw new Error(`${key} also needs: ${missing.join(' ')}`);
  }
  const { weapon, strike, crates, freeze, spells } = rules as Changes;
  const wrong = [weapon, ...crates?.weapons ?? [], crates?.rare?.weapon, ...freeze?.by ?? []].filter(one => one !== undefined && !Object.hasOwn(WEAPONS, one));
  if (wrong.length || crates?.weapons.length === 0) throw new Error(`weapons: ${Object.keys(WEAPONS).join(' ')}`);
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
  return [mode as Start[0], arena as ArenaId | undefined, seed === undefined ? undefined : Number(seed), rules === undefined ? undefined : parseRules(rules)];
}
