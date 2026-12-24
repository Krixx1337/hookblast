import { createRound, step } from '../sim';
import type { BotId, Difficulty, Input } from '../sim/types';
import { imitate, type Person } from './people';

/** Paint Fight in numbers: npx tsx src/party/bots/paint.report.ts [rounds] [difficulty] [bots|idle|weak|decent] */

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
const [, , rounds = '40', difficulty = 'normal', who = 'bots'] = process.argv;
const add = (tally: Record<string, number>, key: string, by = 1) => { tally[key] = (tally[key] ?? 0) + by; };
const total: Record<string, number> = {};
const wins: Record<string, number> = {};
const played: Record<string, number> = {};
const shares: number[] = [];
let ticks = 0;
let slowest = 0;
const from = performance.now();

for (let seed = 1; seed <= Number(rounds); seed++) {
  const cast = BOTS.map((_, i) => BOTS[(i + seed) % 4]);
  if (seed & 4) cast.reverse();
  const names: string[] = cast.map(() => 'bots');
  if (who !== 'bots') names[0] = who;
  const round = createRound({
    event: 'paint', arena: 'canvas', seed, difficulty: difficulty as Difficulty,
    drivers: cast.map((bot, i) => (i === 0 && who !== 'bots' ? { kind: 'human' } : { kind: 'bot', bot })),
  });
  const { edges, counts } = round.paint!;
  const turned = new Set<number>();
  const before: (number | undefined)[] = edges.map(() => undefined);
  let leader = -1;
  let changes = 0;
  while (!round.over && round.tick < 6000) {
    const inputs: (Input | undefined)[] = who === 'bots' ? [] : [imitate(who as Person, round, 0)];
    const at = performance.now();
    step(round, inputs);
    slowest = Math.max(slowest, performance.now() - at);
    ticks++;
    for (const event of round.events) {
      if (event.type === 'paint') {
        add(total, event.how, event.edges.length);
        for (const i of event.edges) {
          if (before[i] !== undefined) turned.add(i);
          before[i] = event.seat;
        }
      } else if (event.type === 'fire' || event.type === 'grab' || event.type === 'hit' && event.by !== event.seat) add(total, event.type);
    }
    const best = counts.indexOf(Math.max(...counts));
    // The first seconds are a scramble, not a lead. A tie changes nothing.
    if (round.tick > round.startsAt + 300 && best !== leader && (leader < 0 || counts[best] > counts[leader])) {
      if (leader >= 0) changes++;
      leader = best;
    }
  }
  const painted = counts.reduce((a, b) => a + b);
  add(total, 'painted', painted / edges.length * 100);
  add(total, 'turned', turned.size / edges.length * 100);
  add(total, 'leads', changes);
  if (changes) add(total, 'rounds with a new leader');
  if (round.winners.length > 1) add(total, 'ties');
  shares.push(Math.max(...counts) / edges.length * 100);
  names.forEach((name, seat) => {
    add(played, name);
    add(total, `share ${name}`, counts[seat] / edges.length * 100);
    if (round.winners.includes(seat)) add(wins, name);
  });
}
shares.sort((a, b) => a - b);
const at = (part: number) => shares[Math.floor((shares.length - 1) * part)].toFixed(0);
console.log(`${difficulty} ${who}, ${rounds} rounds`);
console.log(`winner's share ${at(0)}/${at(0.1)}/${at(0.5)}/${at(0.9)}/${at(1)}%`);
console.log(`wins ${Object.keys(played).map(name => `${name} ${Math.round(100 * (wins[name] ?? 0) / played[name])}%`).join(' ')}`);
console.log(`per round: ${Object.entries(total).map(([key, value]) => `${key} ${(value / (key.startsWith('share') ? played[key.slice(6)] : Number(rounds))).toFixed(1)}`).join(', ')}`);
console.log(`${((performance.now() - from) / ticks).toFixed(2)} ms a tick, slowest ${slowest.toFixed(0)} ms`);
