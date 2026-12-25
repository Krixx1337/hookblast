import { add, type Played, type Tally } from './play';
import { byTemper, uneven } from './tempers';

const ORDER = (a: number, b: number) => a - b;
export const at = (values: readonly number[], share: number): number => [...values].sort(ORDER)[Math.floor((values.length - 1) * share)] ?? 0;
export const percent = (part: number, whole: number): string => `${Math.round(100 * (part || 0) / (whole || 1))}%`;
export const merge = (tallies: readonly Tally[]): Tally => {
  const sum: Tally = {};
  for (const tally of tallies) for (const [key, value] of Object.entries(tally)) add(sum, key, value);
  return sum;
};
const workOf = (rounds: readonly Played[]) => merge(rounds.map(({ worked }) => worked as Tally));
const giftsOf = (rounds: readonly Played[]) => merge(rounds.map(({ gifts }) => gifts as Tally));
const openedOf = (rounds: readonly Played[]) => rounds.reduce((sum, { seen }) => sum + Object.entries(seen).reduce((all, [key, times]) => all + (key.startsWith('got ') ? times : 0), 0), 0);
/** Crates of one weapon that have to be opened before it says something that it never hit. */
const ENOUGH = 8;
const list = (tally: Tally, whole = Object.values(tally).reduce((a, b) => a + b, 0)) =>
  Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([key, value]) => `${key} ${percent(value, whole)}`).join('  ') || 'none';

/** Seconds the middle round should last at least and at most, between normal bots. */
const USUAL = [20, 45] as const;
/** By mode, where that is different: one hit is quick, and football can go on until its clock runs out. */
const LENGTHS: Record<string, readonly [number, number]> = { boomerang: [16, 32], football: [20, 50] };
/** Share of those who are out that the rising water may take. */
const TIDE = 0.25;
/** Seconds that hardly any round should go past, and the share that may. See docs/pacing.md. */
const LONG = 60;
const FEW = 0.1;

export interface Verdict {
  /** Broken: more rounds won't change that. */
  broken: string[];
  /** Worth a look. */
  odd: string[];
}

/** Somebody's wins, against their fair share. Only what is no longer luck counts. */
function unfair(wins: number, rounds: number, share: number): boolean {
  return Math.abs(wins - rounds * share) > 3 * Math.sqrt(rounds * share * (1 - share));
}

export function judge(rounds: readonly Played[], mode: string, plain: boolean): Verdict {
  const count = rounds.length;
  const [broken, odd]: [string[], string[]] = [[], []];
  const endless = rounds.filter(({ over }) => !over).length;
  if (endless) broken.push(`${endless} never ended`);
  const ties = rounds.filter(({ tie }) => tie).length;
  if (ties > count * 0.25) broken.push(`ties ${percent(ties, count)}`);
  else if (ties > count * 0.08 + 1) odd.push(`ties ${percent(ties, count)}`);
  const middle = at(rounds.map(({ seconds }) => seconds), 0.5);
  const [least, most] = LENGTHS[mode.split('@')[0]] ?? USUAL;
  if (plain && (middle < least * 0.7 || middle > most * 1.4)) broken.push(`middle round ${middle.toFixed(0)}s, wanted ${least}-${most}s`);
  else if (plain && (middle < least || middle > most)) odd.push(`middle round ${middle.toFixed(0)}s, wanted ${least}-${most}s`);
  const long = rounds.filter(({ seconds }) => seconds > LONG).length;
  if (plain && long > count * FEW) odd.push(`over ${LONG}s ${percent(long, count)}`);
  const out = merge(rounds.map(({ how }) => how));
  const all = Object.values(out).reduce((a, b) => a + b, 0);
  if (plain && (out.tide ?? 0) > all * TIDE) odd.push(`tide ${percent(out.tide, all)}`);
  for (const [weapon, times] of Object.entries(workOf(rounds))) if (!times) odd.push(`the ${weapon} never did anything to a rival or the ball`);
  const crates = merge(rounds.map(({ seen }) => seen));
  if (crates.crate > count && !openedOf(rounds)) odd.push('nobody opened a crate');
  for (const [weapon, times] of Object.entries(giftsOf(rounds))) {
    const opened = Object.entries(crates).reduce((sum, [key, value]) => sum + (key.startsWith('got ') && key.endsWith(weapon) ? value : 0), 0);
    if (!times && opened >= ENOUGH) odd.push(`the ${weapon} out of ${opened} crates never did anything`);
  }
  const stood = rounds.filter(one => one.stood).length;
  // Volleyball is mostly waiting for the ball.
  if (!mode.startsWith('volley') && stood > count * 0.05 + 1) odd.push(`somebody stood about in ${percent(stood, count)}`);
  const share = rounds.reduce((sum, { winners }) => sum + winners.length, 0) / count / 4;
  for (const seat of [0, 1, 2, 3]) {
    const wins = rounds.filter(({ winners }) => winners.includes(seat)).length;
    if ((rounds[0].names[0] in NOT_BOTS ? seat > 0 : true) && unfair(wins, count, share)) odd.push(`seat ${seat} wins ${percent(wins, count)}`);
  }
  return { broken, odd };
}

const NOT_BOTS: Record<string, true> = { idle: true, weak: true, decent: true, thrower: true, slasher: true };

/** The same rounds played the same way give the same one. */
export const fingerprint = (rounds: readonly Played[]): string => {
  let sum = 0;
  for (const { print } of rounds) sum = Math.imul(sum, 31) + parseInt(print, 16) | 0;
  return (sum >>> 0).toString(16).padStart(8, '0');
};

/** Wins of the person and of a bot. Between bots they say nothing. */
function winsOf(rounds: readonly Played[]): string {
  if (!(rounds[0].names[0] in NOT_BOTS)) return '';
  const wins = (seats: readonly number[]) => percent(rounds.flatMap(({ winners }) => seats.filter(seat => winners.includes(seat))).length, rounds.length * seats.length);
  return `wins ${rounds[0].names[0]} ${wins([0])}  bots ${wins([1, 2, 3])}  `;
}

const spread = (values: readonly number[]) => [0.1, 0.5, 0.9].map(share => at(values, share).toFixed(0)).join('/') + 's';

/** The longest anybody sat out in the middle round and in a slow one, and how much of the time players spent that way. */
export function waits(rounds: readonly Played[]): string {
  const longest = rounds.map(({ wait }) => wait);
  const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
  const share = percent(sum(rounds.flatMap(({ sat }) => sat)), sum(rounds.map(({ seconds, sat }) => seconds * sat.length)));
  return at(longest, 1) ? `wait ${[0.5, 0.9].map(part => at(longest, part).toFixed(0)).join('/')}s, ${share} of the time` : 'no waiting';
}

/** One line: enough to compare by. */
export function line(rounds: readonly Played[]): string {
  const seconds = rounds.map(one => one.seconds);
  return `${spread(seconds).padEnd(10)} longest ${at(seconds, 1).toFixed(0).padStart(3)}s  over ${LONG}s ${percent(seconds.filter(one => one > LONG).length, seconds.length).padStart(3)}  ${waits(rounds).padEnd(29)}  ties ${percent(rounds.filter(({ tie }) => tie).length, rounds.length).padStart(3)}  ${winsOf(rounds)}temper ${uneven(rounds)}  [${fingerprint(rounds)}]`;
}

/** What players did with their weapons and with crates, a round. */
export function used(rounds: readonly Played[]): string {
  const each = (tally: Tally) => Object.entries(tally).map(([weapon, times]) => `${weapon} ${(times / rounds.length).toFixed(1)}`).join(' ');
  const opened = openedOf(rounds);
  // Where players were dealt different ones, no weapon should win much more than its share.
  const mixed = rounds.filter(({ owns }) => new Set(owns).size > 1);
  const wins: Tally = {};
  const dealt: Tally = {};
  for (const { owns, winners } of mixed) owns.forEach((weapon, seat) => { add(dealt, weapon); add(wins, weapon, winners.includes(seat) ? 1 / winners.length : 0); });
  const luck = mixed.length ? `  wins with ${Object.keys(dealt).map(weapon => `${weapon} ${percent(wins[weapon], dealt[weapon])}`).join(' ')}` : '';
  return `hits: ${each(workOf(rounds))}${opened ? `  crates ${(opened / rounds.length).toFixed(1)}: ${each(giftsOf(rounds))}` : ''}${luck}`;
}

/** Everything about one kind of round. */
export function details(rounds: readonly Played[]): string {
  const count = rounds.length;
  const seen = merge(rounds.map(one => one.seen));
  const firsts = rounds.flatMap(({ first }) => first ?? []);
  const out: string[] = [];
  if (firsts.length) out.push(`first out ${spread(firsts.map(one => one.at))}, seat 0 in ${percent(firsts.filter(({ seat }) => !seat).length, count)}`);
  out.push(`wins by seat ${[0, 1, 2, 3].map(seat => rounds.filter(({ winners }) => winners.includes(seat)).length).join('/')}   somebody stood about in ${percent(rounds.filter(({ stood }) => stood).length, count)}`);
  const idled = Object.entries(merge(rounds.map(one => one.idled))).sort((a, b) => b[1] - a[1]).slice(0, 12);
  if (idled.length) out.push(`stood about: ${idled.map(([place, times]) => `${place} ${times}x`).join('  ')}`);
  if (firsts.length) out.push(`out by ${list(merge(rounds.map(({ how }) => how)))}`);
  const tricks = merge(rounds.map(one => one.tricks));
  if (Object.keys(tricks).length) out.push(`cut by ${list(tricks)}`);
  const goals = rounds.reduce((sum, { score }) => sum + score[0] + score[1], 0);
  if (goals) out.push(`points a round ${(goals / count).toFixed(1)}`);
  const maps = [...new Set(rounds.map(({ map }) => map))].sort();
  if (maps.length > 1 || rounds[0].broken !== undefined) {
    for (const map of maps) {
      const here = rounds.filter(one => one.map === map);
      const gone = here.flatMap(({ broken }) => broken ?? []);
      out.push(`${map.padEnd(12)} ${String(here.length).padStart(3)} rounds  ${spread(here.map(({ seconds }) => seconds)).padEnd(10)}${gone.length ? `  broken ${percent(gone.reduce((a, b) => a + b, 0), gone.length)}` : ''}`);
    }
  }
  const work = Object.entries(workOf(rounds));
  if (work.length > 1) out.push(`hit a rival or the ball, a round: ${work.map(([weapon, times]) => `${weapon} ${(times / count).toFixed(1)}`).join('  ')}`);
  out.push(`a round: ${Object.entries(seen).sort((a, b) => b[1] - a[1]).map(([key, value]) => `${key} ${(value / count).toFixed(1)}`).join('  ')}`);
  out.push(`wins by temper, low/high half: ${byTemper(rounds)}`);
  // Between bots, the line above says it all.
  const names = rounds[0].names[0] in NOT_BOTS ? [rounds[0].names[0], 'bots'] : [];
  const keys = Object.entries(seen).sort((a, b) => b[1] - a[1]).map(([key]) => key);
  for (const name of names) {
    const own = rounds.flatMap(one => one.names.flatMap((other, seat) => (other === name ? [one.by[seat]] : [])));
    const mine = merge(own);
    out.push(`${name.padEnd(8)} ${keys.filter(key => mine[key]).map(key => `${key} ${(mine[key] / own.length).toFixed(1)}`).join('  ')}`);
  }
  out.push(`${(rounds.reduce((sum, { thinking }) => sum + thinking, 0) / rounds.reduce((sum, { ticks }) => sum + ticks, 0)).toFixed(3)} ms a step`);
  return out.map(text => `  ${text}`).join('\n');
}
