import { parseArgs } from 'node:util';
import { parseRules } from '../shell/link';
import { createMatch, MODES, type MatchMode } from '../shell/match';
import { ARENAS } from '../sim';
import { EVENTS } from '../sim/events';
import { LEGACY_TWISTS, over, problemWith, type Changes } from '../sim/rules';
import type { ArenaId, Difficulty, EventId } from '../sim/types';
import { TRAITS } from './temper';
import { cardsFor, type VariantMode } from '../shell/variants';
import { turn, type Settings } from './check/knobs';
import type { Fixture, Played } from './check/play';
import { CORES, playAll } from './check/pool';
import { byTemper } from './check/tempers';
import { details, judge, line, used } from './check/verdict';

const HELP = `Plays rounds without a screen, several at a time, and says how they went.

  npm run bots                                      every mode, quickly
  npm run bots -- boomerang                         one mode, with details
  npm run bots -- boomerang --full                  160 rounds; stops after the first 32 if something is broken
  npm run bots -- fuse@grove --rules '{"strike":"out"}'  any mix of event, map and rules
  npm run bots -- dry --rules '{"loadout":["hammer","laser"],"deal":"each"}'  a weapon each
  npm run bots -- all --mixes                       a line for every card that all modes, or one, can deal, worst first
  npm run bots -- dry --rules '{"physics":{"move":{"gravity":900}}}'   and physics, of which physics.ts has the list

  --twist moon                                  any mix with a round twist
  --level easy,normal,hard     --who bots,idle,weak,decent,thrower,slasher     --rounds 60
  --set habits.sly.tricks=0.8,normal.error=0.1   against the same rounds without it
  --try 'habits.parry.base=0.1,0.2,0.3'       a line for each; more numbers with ;
  --set temper.range.low=200                  the least or most (.high) a bot can roll; temper.range=300 gives it to all of them
                                              ${TRAITS.join(' ')}

"wait 15/27s, 21% of the time": the longest anybody sat out, or in a bubble, in the middle round and in one of the slowest tenth, and how
much of all players' time went that way. docs/pacing.md says how to read it.

"temper slash 12/38%" at the end of a line: bots with a slash in the lower half of what they can roll win 12%, in the upper half 38%.
25% is fair between bots, also in teams, who share a win. The line only says what is more than luck, the details say all of it.
32 rounds only show the worst of it, so "even" means little without --full.

"wins by weapon dealt: laser 38%  hammer 12%": the same, by what a bot was dealt, where they weren't all dealt the same. What it
picked up from crates doesn't count.

The [code] at the end only changes when play or its events did.
Whether it is fun, only a person can say.`;

const QUICK = 32;
const FULL = 160;

const { values, positionals: [what = 'all'] } = parseArgs({
  allowPositionals: true,
  options: {
    level: { type: 'string', default: 'normal' }, who: { type: 'string', default: 'bots' }, rounds: { type: 'string' }, full: { type: 'boolean', default: false },
    rules: { type: 'string' }, twist: { type: 'string' }, set: { type: 'string' }, try: { type: 'string' }, mixes: { type: 'boolean', default: false }, help: { type: 'boolean', default: false },
  },
});

const stop = (text: string): never => { console.error(text); process.exit(1); };
if (values.help) { console.log(HELP); process.exit(0); }

const levels = values.level.split(',') as Difficulty[];
const people = values.who.split(',') as Fixture['who'][];
const all = values.rounds ? Number(values.rounds) : values.full ? FULL : QUICK;
if (levels.some(level => !['easy', 'normal', 'hard'].includes(level))) stop('levels: easy normal hard');
if (people.some(who => !['bots', 'idle', 'weak', 'decent', 'thrower', 'slasher'].includes(who))) stop('who: bots idle weak decent thrower slasher');
if (values.twist && values.twist !== 'bounty' && !Object.hasOwn(LEGACY_TWISTS, values.twist)) stop(`twists: bounty ${Object.keys(LEGACY_TWISTS).join(' ')}`);
if (!(all > 0)) stop('--rounds wants a number');
if (values.mixes && (values.rules || values.twist || values.set || values.try)) stop('--mixes only goes with --level, --who, --rounds and --full');
const twist = values.twist as Fixture['twist'];
const legacy = twist && twist !== 'bounty' ? LEGACY_TWISTS[twist] : undefined;

/** The maps and rules a mode deals by itself, or the ones asked for. */
function fixturesOf(mode: string): Pick<Fixture, 'event' | 'arena' | 'rules'>[] {
  let extra: Changes | undefined;
  try { extra = values.rules ? parseRules(values.rules) : undefined; } catch (error) { stop((error as Error).message); }
  const fixture = (event: EventId, arena: ArenaId, rules?: Changes) => {
    const mixed = rules || extra ? over(rules, extra) : undefined;
    const problem = problemWith(event, over(legacy, mixed));
    if (problem) stop(`${event}@${arena}: ${problem}`);
    return { event, arena, ...(mixed && { rules: mixed }) };
  };
  if (mode.includes('@')) {
    const [event, arena] = mode.split('@');
    if (!Object.hasOwn(EVENTS, event) || !ARENAS.some(({ id }) => id === arena)) stop(`events: ${Object.keys(EVENTS).join(' ')}\nmaps: ${ARENAS.map(({ id }) => id).join(' ')}`);
    return Array.from({ length: all }, () => fixture(event as EventId, arena as ArenaId));
  }
  if (!MODES.includes(mode as never)) stop(`modes: ${MODES.join(' ')}, or event@map\n\n${HELP}`);
  const match = createMatch(mode as MatchMode, 1, undefined, {}, false);
  return Array.from({ length: all }, () => { const { event, arena, rules } = match.next(); return fixture(event, arena, rules); });
}

const settingsOf = (text: string): Settings => Object.fromEntries(text.split(',').map(one => { const [path, value] = one.split('='); return [path.trim(), Number(value)]; }));

/** Every way to combine what is to be tried. */
function variants(): Settings[] {
  if (values.try) {
    return values.try.split(';').reduce<Settings[]>((so, part) => {
      const [path, options] = part.split('=');
      return so.flatMap(one => options.split(',').map(value => ({ ...one, [path.trim()]: Number(value) })));
    }, [{}]);
  }
  return values.set ? [{}, settingsOf(values.set)] : [{}];
}

const label = (settings: Settings) => Object.entries(settings).map(([path, value]) => `${path}=${value}`).join(' ');

const modes = what === 'all' ? [...MODES] : what.split(',');
/** Rounds as the mode deals them, and with --mixes the same rounds once for every card. */
function dealsOf(mode: string): { name: string; fixtures: Pick<Fixture, 'event' | 'arena' | 'rules' | 'twist'>[] }[] {
  const plain = fixturesOf(mode).map(one => ({ ...one, twist }));
  if (!values.mixes) return [{ name: mode, fixtures: plain }];
  if (mode.includes('@') || mode === 'playground') stop('--mixes wants a mode with cards');
  const [{ event, rules: base }] = plain;
  return cardsFor(mode as VariantMode, event, base).map(({ id, rules, twist }) => ({ name: `${mode} ${id}`, fixtures: plain.map(one => ({ ...one, rules, twist })) }));
}
const groups = modes.flatMap(mode => dealsOf(mode).flatMap(({ name, fixtures }) => levels.flatMap(level => people.map(who => ({
  mode, level, who, name: [name, level, who].join(' '), fixtures: fixtures.map((one, i): Fixture => ({ ...one, seed: i + 1, level, who })),
})))));
const ways = variants();
// Nothing is played in this process, so it can find out here whether they exist.
try { ways.forEach(turn); } catch (error) { stop((error as Error).message); }
const began = performance.now();
const wide = Math.max(...groups.map(({ name }) => name.length), ...ways.map(way => label(way).length + 2));
let played = 0;
let bad = false;

for (const way of ways) {
  if (label(way)) console.log(label(way));
  // All groups together, so nobody waits for the last round of one.
  const run = async (from: number, to: number, which = groups) => {
    const results = await playAll(which.flatMap(({ fixtures }) => fixtures.slice(from, to)), way);
    played += results.length;
    const each = Math.min(to, all) - from;
    return which.map((_, i) => results.slice(i * each, (i + 1) * each));
  };
  const rounds: Played[][] = await run(0, QUICK);
  const verdict = (i: number) => judge(rounds[i], groups[i].mode, groups[i].level === 'normal' && groups[i].who === 'bots');
  const going = groups.filter((_, i) => all > QUICK && !verdict(i).broken.length);
  if (going.length) (await run(QUICK, all, going)).forEach((more, i) => rounds[groups.indexOf(going[i])].push(...more));
  const order = groups.map((_, i) => i);
  const trouble = (i: number) => verdict(i).broken.length * 100 + verdict(i).odd.length;
  if (values.mixes) order.sort((a, b) => trouble(b) - trouble(a) || a - b);
  for (const i of order) {
    const { name } = groups[i];
    const { broken, odd } = verdict(i);
    bad ||= broken.length > 0;
    console.log(`${name.padEnd(wide)} ${broken.length ? 'BROKEN' : odd.length ? 'look  ' : 'ok    '} ${String(rounds[i].length).padStart(3)}x ${line(rounds[i])}`);
    if (values.mixes) console.log(`${' '.repeat(wide)}   ${used(rounds[i])}`);
    for (const text of [...broken, ...odd]) console.log(`${' '.repeat(wide)} - ${text}`);
    if (groups.length === 1 && !values.try) console.log(details(rounds[i]));
  }
  if (groups.length > 1) console.log(`wins by temper, low/high half, all together: ${byTemper(rounds.flat())}`);
}
console.log(`${played} rounds in ${((performance.now() - began) / 1000).toFixed(1)}s on ${CORES} cores`);
if (bad) process.exitCode = 1;
