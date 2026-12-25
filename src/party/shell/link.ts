import { ARENAS } from '../sim';
import { over, physicsOf, poolProblem, problemWith, rulesOf, type Changes, type Pool } from '../sim/rules';
import type { ArenaId } from '../sim/types';
import { WEAPONS } from '../sim/weapons';
import { createMatch, MODES, type MatchMode } from './match';

/** For whoever builds the game: rules as text, for `npm run bots` and for a link that starts a round. */

type Fields = Record<string, unknown>;
/** One of everything, to compare with. */
const { crates: usual, ...others } = rulesOf({ event: 'dry', twist: 'moon' });
const EXAMPLE: Fields = { ...others, away: 1, regrow: 1, goal: { ...others.goal, seconds: 1, points: 1, golden: 1, hurry: [] }, loadout: [], crates: { ...usual, pool: [], shots: 1, lasts: 1 } };
const STRIKES: Record<ReturnType<typeof rulesOf>['strike'], true> = { throw: true, catch: true, out: true };
const COUNTS: Record<ReturnType<typeof rulesOf>['goal']['counts'], true> = { nothing: true, goals: true, splashes: true, held: true, paint: true };
const DEALS: Record<ReturnType<typeof rulesOf>['deal'], true> = { same: true, each: true };
/** What rules used to be called, and what to write now. */
const RENAMED: Record<string, string> = { weapon: '"loadout":["hammer"]', mod: '"loadout":[{"weapon":"hammer","mod":"big"}]' };
const RENAMED_CRATES: Record<string, string> = { weapons: '"crates":{"pool":["hammer"]}', rare: '"crates":{"pool":["hammer",{"weapon":"laser","mod":"freeze","weight":0.2}]}' };
/** Changes to these need every one of these fields. */
const WHOLE: Record<string, readonly string[]> = { spells: ['change', 'first', 'gap', 'lasts'] };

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

function checkPool(name: string, pool: Pool): void {
  for (const choice of pool) {
    const kit: unknown = typeof choice === 'string' ? { weapon: choice } : choice;
    if (!isFields(kit) || typeof kit.weapon !== 'string' || !Object.hasOwn(WEAPONS, kit.weapon)) throw new Error(`${name}: weapons are ${Object.keys(WEAPONS).join(' ')}`);
    if (misfit(kit, { weapon: '', mod: '', weight: 1 }, 'kit')) throw new Error(`${name}: a kit takes a weapon, and maybe a mod and a weight`);
  }
  const problem = poolProblem(name, pool);
  if (problem) throw new Error(problem);
}

/** Changes to the rules, from JSON. Throws when something is wrong with them. */
export function parseRules(text: string): Changes {
  const json: unknown = JSON.parse(text);
  if (!isFields(json)) throw new Error('rules look like {"loadout":["grenade"]}');
  // JSON can't say `undefined`, so `null` does.
  const rules: Fields = Object.fromEntries(Object.entries(json).map(([key, value]) => [key, value ?? undefined]));
  const old = Object.keys(rules).find(key => Object.hasOwn(RENAMED, key));
  if (old) throw new Error(`'${old}' is part of the loadout now: ${RENAMED[old]}`);
  const oldCrates = isFields(rules.crates) && Object.keys(rules.crates).find(key => Object.hasOwn(RENAMED_CRATES, key));
  if (oldCrates) throw new Error(`'crates.${oldCrates}' is part of the pool now: ${RENAMED_CRATES[oldCrates]}`);
  if ('crates' in json && json.crates === null) throw new Error('"crates":false turns crates off');
  const known = [...Object.keys(EXAMPLE), 'physics'];
  const unknown = Object.keys(rules).filter(key => !known.includes(key));
  if (unknown.length) throw new Error(`no such rules: ${unknown.join(' ')}\nrules: ${known.join(' ')}`);
  for (const [key, value] of Object.entries(rules)) {
    if (value === undefined && (key in WHOLE || key === 'physics') || key === 'crates' && value === false) continue;
    const wrong = key === 'physics' ? !isFields(value) && key : misfit(value, EXAMPLE[key], key);
    if (wrong) throw new Error(`no such thing, or the wrong kind of value: ${wrong}`);
    const missing = WHOLE[key]?.filter(field => !(field in (value as Fields)));
    if (missing?.length) throw new Error(`${key} also needs: ${missing.join(' ')}`);
  }
  const { goal, loadout, deal, strike, crates, spells } = rules as Changes;
  if (goal?.counts !== undefined && !Object.hasOwn(COUNTS, goal.counts)) throw new Error(`goal.counts: ${Object.keys(COUNTS).join(' ')}`);
  if (goal?.hurry?.some(second => typeof second !== 'number')) throw new Error('goal.hurry: a list of seconds');
  if (loadout) checkPool('loadout', loadout);
  if (crates && crates.pool) checkPool('crates.pool', crates.pool);
  if (deal !== undefined && !Object.hasOwn(DEALS, deal)) throw new Error(`deal: ${Object.keys(DEALS).join(' ')}`);
  if (strike !== undefined && !Object.hasOwn(STRIKES, strike)) throw new Error(`strike: ${Object.keys(STRIKES).join(' ')}`);
  physicsOf({ event: 'dry', rules: rules as Changes });
  if (spells) physicsOf({ event: 'dry', rules: { physics: spells.change } });
  return rules as Changes;
}

type Start = [mode: Exclude<MatchMode, 'quick'>, arena?: ArenaId, seed?: number, rules?: Changes];

/** What `/party.html?play=catch&map=range&seed=7&rules={"loadout":["grenade"]}` asks for. Nothing without `play`. Throws like `parseRules`. */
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
