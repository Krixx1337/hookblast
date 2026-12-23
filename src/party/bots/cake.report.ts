import { createRound, floorUnder, step } from '../sim';
import type { BotId, Difficulty, Input } from '../sim/types';
import { imitate, type Person } from './people';

/** Layer Cake floor by floor: npx tsx src/party/bots/cake.report.ts [rounds] [difficulty] [bots|idle|weak|decent] */

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
const FLOORS = [8, 15, 22, 29].map(row => row * 32);
const [, , rounds = '96', difficulty = 'normal', who = 'bots'] = process.argv;
const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1] ?? 0;
const share = (values: number[]) => { const all = values.reduce((a, b) => a + b, 0) || 1; return values.map(value => `${Math.round(100 * value / all)}%`).join(' '); };

/** Two layouts, each either way round, told apart by how many tiles they have. */
const cakes = new Map<number, ReturnType<typeof blank>>();
const blank = () => ({
  lengths: [] as number[], deaths: [] as number[], first: [] as number[], ties: 0, wins: 0, ups: 0, downs: 0, winnerFloor: [0, 0, 0, 0],
  time: [0, 0, 0, 0], arrive: FLOORS.map(() => [] as number[]), broken: [0, 0, 0, 0], cracked: 0, how: {} as Record<string, number>, late: 0,
});

for (let seed = 1; seed <= Number(rounds); seed++) {
  const cast = BOTS.map((_, i) => BOTS[(i + seed) % 4]);
  if (seed & 4) cast.reverse();
  const round = createRound({
    event: 'dry', arena: 'cake', seed, difficulty: difficulty as Difficulty,
    drivers: cast.map((bot, i) => (i === 0 && who !== 'bots' ? { kind: 'human' } : { kind: 'bot', bot })),
  });
  const size = round.blocks.length;
  const cake = cakes.get(size) ?? blank();
  cakes.set(size, cake);
  const on = round.players.map(() => 0);
  const inputs: (Input | undefined)[] = [];
  const seconds = () => (round.tick - round.startsAt) / 60;
  const outs: number[] = [];
  while (!round.over && round.tick < 90 * 60) {
    if (who !== 'bots') inputs[0] = imitate(who as Person, round, 0);
    step(round, inputs);
    for (const event of round.events) {
      if (event.type === 'splash') { outs.push(seconds()); cake.how[event.how] = (cake.how[event.how] ?? 0) + 1; }
      if (event.type === 'crack') cake.cracked += event.blocks.length;
    }
    round.players.forEach((player, seat) => {
      if (player.out || round.tick < round.startsAt) return;
      const floor = player.grounded ? FLOORS.indexOf(floorUnder(round, player.position)?.y ?? 0) : on[seat];
      if (floor < 0) return;
      cake.time[floor]++;
      if (floor > on[seat]) cake.downs++;
      if (floor < on[seat]) cake.ups++;
      if (floor !== on[seat] && floor > 0) cake.arrive[floor].push(seconds());
      on[seat] = floor;
    });
  }
  cake.lengths.push(seconds());
  cake.deaths.push(...outs);
  cake.first.push(outs[0]);
  cake.late += outs.filter(at => at > 35).length;
  if (round.winners.length > 1) cake.ties++;
  if (round.winners.includes(0)) cake.wins++;
  for (const seat of round.winners) cake.winnerFloor[on[seat]]++;
  for (const { y, broken } of round.blocks) if (broken) cake.broken[FLOORS.indexOf(y)]++;
}

for (const [size, cake] of cakes) {
  const played = cake.lengths.length;
  const per = (count: number) => (count / played).toFixed(1);
  const sorted = [...cake.lengths].sort((a, b) => a - b);
  console.log(`${size} blocks, ${played} rounds: ${sorted[played * 0.1 | 0].toFixed(0)}/${median(cake.lengths).toFixed(0)}/${sorted[played * 0.9 | 0].toFixed(0)}s`
    + ` ties ${cake.ties} seat 0 wins ${cake.wins} | first out ${median(cake.first).toFixed(0)}s, after the tide starts ${Math.round(100 * cake.late / cake.deaths.length)}%`
    + ` | time by floor ${share(cake.time)} | reached at ${cake.arrive.slice(1).map(at => median(at).toFixed(0)).join('/')}s | down ${per(cake.downs)} up ${per(cake.ups)}`
    + ` | winner on ${cake.winnerFloor.join('/')} | tiles gone ${cake.broken.map(per).join('/')} cracked ${per(cake.cracked)} | ${JSON.stringify(cake.how)}`);
}
