import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createMatch } from '../shell/match';
import { createRound, step } from '../sim';
import type { BotId, Difficulty, Input } from '../sim/types';
import { imitate, type Person } from './people';

/** Boomerang in numbers, by the mode's own rules: npx tsx src/party/bots/boomerang.report.ts [rounds] [difficulty] [bots|idle|weak|decent|thrower|slasher] [processes] */

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
const [, file, rounds = '100', difficulty = 'normal', who = 'bots', processes = '3', part] = process.argv;
type Tally = Record<string, number>;
const add = (tally: Tally, key: string, by = 1) => { tally[key] = (tally[key] ?? 0) + by; };

interface Numbers {
  seconds: number[];
  firsts: number[];
  /** Everything that gets counted, by what it is, and by who did it. */
  total: Tally;
  how: Tally;
  tricks: Tally;
  by: Record<string, Tally>;
  /** By map layout: how long, how much bamboo was cut, and rounds in which somebody stood about. */
  layouts: Record<string, { seconds: number[]; cut: number[]; still: number }>;
}

/** Standing about: this long without getting this far away. */
const STILL = { ticks: 300, radius: 60 };

function measure(from: number, every: number): Numbers {
  const { rules } = createMatch('boomerang', 1).next();
  const all: Numbers = { seconds: [], firsts: [], total: {}, how: {}, tricks: {}, by: {}, layouts: {} };
  const { seconds, firsts, total, how, tricks, by } = all;
  for (let seed = from; seed <= Number(rounds); seed += every) {
    const cast = BOTS.map((_, i) => BOTS[(i + seed) % 4]);
    if (seed & 4) cast.reverse();
    const names: string[] = [...cast];
    if (who !== 'bots') names[0] = who;
    const round = createRound({
      event: 'dry', arena: 'grove', seed, difficulty: difficulty as Difficulty, rules,
      drivers: cast.map((bot, i) => (i === 0 && who !== 'bots' ? { kind: 'human' } : { kind: 'bot', bot })),
    });
    const layout = all.layouts[`${round.blocks.length} blocks`] ??= { seconds: [], cut: [], still: 0 };
    const camps = round.players.map(({ position }) => ({ spot: position, since: round.startsAt }));
    let still = false;
    const inputs: (Input | undefined)[] = [];
    const count = (seat: number, key: string) => { add(total, key); add(by[names[seat]] ??= {}, key); };
    const since = () => (round.tick - round.startsAt) / 60;
    while (!round.over && round.tick < 90 * 60) {
      const began = performance.now();
      if (who !== 'bots') inputs[0] = imitate(who as Person, round, 0);
      step(round, inputs);
      add(total, 'thinking', performance.now() - began);
      add(total, 'ticks');
      round.players.forEach(({ position, out }, seat) => {
        const { spot, since } = camps[seat];
        if (out || Math.hypot(position.x - spot.x, position.y - spot.y) > STILL.radius) camps[seat] = { spot: { ...position }, since: Math.max(round.tick, round.startsAt) };
        else if (round.tick - since > STILL.ticks) { still = true; if (round.tick - since === STILL.ticks + 1) count(seat, 'still'); }
      });
      for (const event of round.events) {
        if (event.type === 'fire') { count(event.seat, 'throw'); if (round.shots.some(({ owner, curve, age }) => owner === event.seat && curve && age <= 1)) count(event.seat, 'curved'); add(total, 'charge', event.charge); }
        if (event.type === 'slash') count(event.seat, 'slash');
        if (event.type === 'boomerang') count(event.seat, event.action);
        if (event.type === 'pickup') count(event.seat, event.power ?? event.weapon);
        if (event.type === 'timber' && event.phase === 'fall') add(total, 'felled');
        if (event.type === 'break' || event.type === 'grab') add(total, event.type);
        if (event.type !== 'splash') continue;
        add(how, event.how);
        if (event.how === 'cut') { add(tricks, event.trick ?? 'plain'); if (event.by !== undefined) add(by[names[event.by]] ??= {}, `cut ${event.trick ?? 'plain'}`); }
        if (!round.players.some(({ out }, seat) => out && out.tick < round.tick && seat !== event.seat)) {
          firsts.push(since());
          if (event.seat === 0) add(total, 'seat 0 first');
        }
        add(total, 'outs');
      }
    }
    if (!round.over) add(total, 'endless');
    seconds.push(since());
    layout.seconds.push(since());
    const bamboo = round.blocks.filter(({ kind }) => kind === 'brittle');
    layout.cut.push(bamboo.filter(({ broken }) => broken).length / bamboo.length);
    if (still) layout.still++;
    if (round.winners.length > 1) add(total, 'ties');
    names.forEach((name, seat) => {
      add(by[name] ??= {}, 'rounds');
      if (!round.winners.includes(seat)) return;
      add(by[name], 'wins');
      add(total, `seat ${seat}`);
    });
  }
  return all;
}

const merge = (tallies: Tally[]): Tally => tallies.reduce((sum, tally) => { Object.entries(tally).forEach(([key, value]) => add(sum, key, value)); return sum; }, {});
const percent = (part: number, whole: number) => `${Math.round(100 * (part || 0) / (whole || 1))}%`;
const at = (values: number[], share: number) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * share)]?.toFixed(0);
const spread = (values: number[]) => `${at(values, 0.1)}/${at(values, 0.5)}/${at(values, 0.9)}s, longest ${at(values, 1)}s`;

function print(parts: Numbers[]): void {
  const count = Number(rounds);
  const total = merge(parts.map(one => one.total));
  const list = (tally: Tally, whole: number) => Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([key, value]) => `${key} ${percent(value, whole)}`).join('  ');
  const names = [...new Set(parts.flatMap(({ by }) => Object.keys(by)))].sort();
  const by = names.map(name => merge(parts.map(one => one.by[name] ?? {})));
  const tricks = merge(parts.map(one => one.tricks));
  console.log(`${difficulty} ${who}, ${count} rounds`);
  console.log(`  length ${spread(parts.flatMap(one => one.seconds))}  first out ${spread(parts.flatMap(one => one.firsts))}  ties ${percent(total.ties, count)}  never ended ${total.endless ?? 0}`);
  console.log(`  wins ${names.map((name, i) => `${name} ${percent(by[i].wins, by[i].rounds)}`).join('  ')}  seats ${[0, 1, 2, 3].map(seat => total[`seat ${seat}`] ?? 0).join('/')}  seat 0 first out ${percent(total['seat 0 first'], count)}`);
  console.log(`  out by ${list(merge(parts.map(one => one.how)), total.outs)}`);
  console.log(`  cut by ${list(tricks, Object.values(tricks).reduce((sum, one) => sum + one, 0))}`);
  const a = (key: string) => ((total[key] ?? 0) / count).toFixed(1);
  console.log(`  a round: ${['throw', 'curved', 'slash', 'parry', 'orbit', 'fling', 'recall', 'catch', 'pickup', 'drop', 'bounce', 'clash', 'lost', 'stray', 'steal', 'triple', 'giant', 'bomb', 'break', 'felled', 'grab'].map(key => `${key} ${a(key)}`).join('  ')}`);
  console.log(`  charge ${(total.charge / total.throw).toFixed(2)}  ${(total.thinking / total.ticks).toFixed(3)}ms a step`);
  for (const key of [...new Set(parts.flatMap(one => Object.keys(one.layouts)))].sort()) {
    const all = parts.flatMap(one => one.layouts[key] ?? []);
    const lengths = all.flatMap(one => one.seconds);
    const cut = all.flatMap(one => one.cut);
    console.log(`  ${key}: ${lengths.length} rounds  ${spread(lengths)}  bamboo cut ${percent(cut.reduce((sum, one) => sum + one, 0), cut.length)}  somebody stood about in ${percent(all.reduce((sum, one) => sum + one.still, 0), lengths.length)}`);
  }
  const columns = ['still', 'throw', 'curved', 'slash', 'parry', 'orbit', 'fling', 'steal', 'triple', 'giant', 'bomb', 'cut plain', 'cut slash', 'cut parry', 'cut orbit', 'cut curve', 'cut bank', 'cut back'];
  console.log(`  each, a round  ${columns.join(' | ')}`);
  names.forEach((name, i) => console.log(`  ${name.padEnd(13)}  ${columns.map(key => ((by[i][key] ?? 0) / by[i].rounds).toFixed(2).padStart(Math.max(4, key.length))).join(' | ')}`));
}

if (part) process.stdout.write(JSON.stringify(measure(Number(part), Number(processes))));
else {
  const parts = Array.from({ length: Number(processes) }, (_, i) => new Promise<Numbers>((done, fail) => {
    let text = '';
    const child = spawn(process.execPath, [...process.execArgv, fileURLToPath(new URL(import.meta.url)), rounds, difficulty, who, processes, String(i + 1)], { stdio: ['ignore', 'pipe', 'inherit'] });
    child.stdout.on('data', chunk => { text += chunk; });
    child.on('close', code => (code ? fail(new Error(`${file} stopped with ${code}`)) : done(JSON.parse(text) as Numbers)));
  }));
  print(await Promise.all(parts));
}
