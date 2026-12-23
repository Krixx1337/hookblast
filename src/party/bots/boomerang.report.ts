import { createRound, step } from '../sim';
import type { BotId, Difficulty, Input } from '../sim/types';
import { imitate, type Person } from './people';

/** Boomerang in numbers: npx tsx src/party/bots/boomerang.report.ts [rounds] [difficulty] [bots|idle|weak|decent] */

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
const [, , rounds = '100', difficulty = 'normal', who = 'bots'] = process.argv;
const add = (tally: Record<string, number>, key: string, by = 1) => { tally[key] = (tally[key] ?? 0) + by; };
const percent = (part: number, whole: number) => `${Math.round(100 * part / (whole || 1))}%`;
const seconds: number[] = [];
const firsts: number[] = [];
const total: Record<string, number> = {};
const how: Record<string, number> = {};
const wins: Record<string, number> = {};
const places: Record<string, number> = {};
const seats = [0, 0, 0, 0];
const layouts: Record<string, number[]> = {};
let ties = 0;
let outs = 0;
let firstOut = 0;
let thinking = 0;
let ticks = 0;

for (let seed = 1; seed <= Number(rounds); seed++) {
  const cast = BOTS.map((_, i) => BOTS[(i + seed) % 4]);
  if (seed & 4) cast.reverse();
  const names: string[] = [...cast];
  if (who !== 'bots') names[0] = who;
  const round = createRound({
    event: 'dry', arena: 'grove', seed, difficulty: difficulty as Difficulty, rules: { weapon: 'boomerang', endless: true, oneHit: true, crates: undefined },
    drivers: cast.map((bot, i) => (i === 0 && who !== 'bots' ? { kind: 'human' } : { kind: 'bot', bot })),
  });
  const inputs: (Input | undefined)[] = [];
  const since = () => (round.tick - round.startsAt) / 60;
  while (!round.over && round.tick < 90 * 60) {
    const from = performance.now();
    if (who !== 'bots') inputs[0] = imitate(who as Person, round, 0);
    step(round, inputs);
    thinking += performance.now() - from;
    ticks++;
    for (const event of round.events) {
      if (event.type === 'fire' && event.weapon === 'boomerang') { add(total, 'throws'); add(total, 'charge', event.charge); }
      if (event.type === 'boomerang') add(total, event.action);
      if (event.type === 'break') add(total, 'break');
      if (event.type === 'grab') add(total, 'grab');
      if (event.type !== 'splash') continue;
      add(how, event.how);
      if (event.how === 'cut' && round.shots.find(({ kind, owner }) => kind === 'boomerang' && owner === event.by)?.returning) add(total, 'on the way back');
      if (!round.players.some(({ out }, seat) => out && out.tick < round.tick && seat !== event.seat)) {
        firsts.push(since());
        if (event.seat === 0) firstOut++;
      }
      outs++;
    }
  }
  seconds.push(since());
  (layouts[round.blocks.length] ??= []).push(since());
  if (round.winners.length > 1) ties++;
  names.forEach(name => add(places, name));
  for (const seat of round.winners) { seats[seat]++; add(wins, names[seat]); }
}

const at = (values: number[], share: number) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * share)]?.toFixed(0);
const spread = (values: number[]) => `${at(values, 0.1)}/${at(values, 0.5)}/${at(values, 0.9)}s`;
const per = (key: string) => `${key} ${percent(total[key] ?? 0, total.throws)}`;
console.log(`${difficulty} ${who}: ${spread(seconds)} first out ${spread(firsts)} ties ${percent(ties, Number(rounds))} | layouts ${Object.values(layouts).map(spread).join(' ')}`
  + ` | ${Object.entries(how).map(([key, value]) => `${key} ${percent(value, outs)}`).join(' ')} | wins ${Object.keys(places).map(name => `${name} ${percent(wins[name] ?? 0, places[name])}`).join(' ')}`
  + ` | seats ${seats.join('/')} seat 0 first out ${percent(firstOut, Number(rounds))}`
  + ` | throws ${(total.throws / Number(rounds)).toFixed(1)} charge ${(total.charge / total.throws).toFixed(2)} hit ${percent(how.cut, total.throws)} (${percent(total['on the way back'], how.cut)} on the way back)`
  + ` ${['catch', 'pickup', 'drop', 'recall', 'bounce', 'clash', 'lost', 'break', 'grab'].map(per).join(' ')} | ${(thinking / ticks).toFixed(2)}ms`);
