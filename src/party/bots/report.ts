import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ARENAS, createRound, step } from '../sim';
import type { ArenaId, BotId, Difficulty, Driver, Input, RoundSetup } from '../sim/types';
import { mindOf } from './mind';
import { imitate, type Person } from './people';

/** Plays many rounds without a screen and prints how they went: npx tsx src/party/bots/report.ts [arenas] [difficulties] [rounds] */

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
const LEVELS: Difficulty[] = ['easy', 'normal', 'hard'];
const PEOPLE: (Person | 'bots')[] = ['bots', 'idle', 'weak', 'decent'];

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / (values.length || 1);
const quantile = (values: number[], share: number) => values.sort((a, b) => a - b)[Math.floor((values.length - 1) * share)] ?? 0;
const percent = (part: number, whole: number) => `${Math.round(100 * part / (whole || 1))}%`;
const count = (tally: Record<string, number>, key: string | number, by = 1) => { tally[key] = (tally[key] ?? 0) + by; };

/** Seat 0 belongs to the person; the bots take turns in every other place. */
function setupFor(arena: ArenaId, difficulty: Difficulty, who: Person | 'bots', seed: number): RoundSetup {
  const event = ARENAS.find(({ id }) => id === arena)!.event;
  const cast = BOTS.map((_, i) => BOTS[(i + seed) % 4]);
  if (seed & 4) cast.reverse();
  const drivers = cast.map((bot): Driver => ({ kind: 'bot', bot }));
  if (who !== 'bots') drivers[0] = { kind: 'human' };
  return { event, arena, seed, difficulty, drivers, standings: [seed % 3, (seed >> 1) % 3, (seed >> 2) % 3, (seed >> 3) % 3] };
}

function measure(arena: ArenaId, difficulty: Difficulty, who: Person | 'bots', rounds: number) {
  const seconds: number[] = [];
  const how: Record<string, number> = {};
  const wins: Record<string, number> = {};
  const played: Record<string, number> = {};
  const seats = [0, 0, 0, 0];
  const events: Record<string, number> = {};
  /** Ticks each seat was a bot's target, while everyone was still in. */
  const aimed = [0, 0, 0, 0];
  let ties = 0; let hits = 0; let outs = 0; let stuck = 0; let botTicks = 0; let thinking = 0; let steps = 0; let unfinished = 0; let freeings = 0; let late = 0;
  for (let seed = 1; seed <= rounds; seed++) {
    const round = createRound(setupFor(arena, difficulty, who, seed));
    const names = round.players.map(({ driver }) => (driver.kind === 'bot' ? driver.bot : who));
    const still = round.players.map(({ position }) => ({ at: { ...position }, since: 0 }));
    const inputs: (Input | undefined)[] = [];
    let freed = false;
    while (!round.over && round.tick < 90 * 60) {
      const from = performance.now();
      if (who !== 'bots') inputs[0] = imitate(who, round, 0);
      step(round, inputs);
      thinking += performance.now() - from;
      steps++;
      for (const event of round.events) {
        if (event.type === 'hit' && event.seat !== event.by && event.weapon !== 'balloon') hits++;
        if (event.type === 'splash') { outs++; count(how, event.how); }
        if (event.type === 'hook' && event.action !== 'launch') continue;
        if (event.type === 'touch' && event.smash) count(events, 'smash');
        if (event.type === 'freed') freed = true;
        if (event.type === 'fire') count(events, event.weapon);
        count(events, event.type);
      }
      if (round.tick < round.startsAt) continue;
      round.players.forEach((player, seat) => {
        if (player.out || player.caught || player.driver.kind !== 'bot') return;
        botTicks++;
        const { at } = still[seat];
        if (Math.hypot(player.position.x - at.x, player.position.y - at.y) > 40) still[seat] = { at: { ...player.position }, since: round.tick };
        else if (round.tick - still[seat].since > 180) stuck++;
        const { target } = mindOf(round, seat);
        if (target !== undefined && round.players.every(({ out }) => !out)) aimed[target]++;
      });
    }
    if (!round.over) unfinished++;
    if (round.setup.event === 'catch' && !round.clock) late++;
    if (freed) freeings++;
    seconds.push((round.tick - round.startsAt) / 60);
    if (round.setup.event === 'dry' && round.winners.length > 1 || !round.winners.length) ties++;
    names.forEach(name => count(played, name));
    for (const seat of round.winners) { count(wins, names[seat]); seats[seat]++; }
  }
  const per = (key: string) => ((events[key] ?? 0) / rounds).toFixed(1);
  const total = aimed.reduce((a, b) => a + b, 0);
  const share = (of: Record<string, number>, whole: number) => Object.entries(of).map(([key, value]) => `${key} ${percent(value, whole)}`).join(' ');
  const winners = Object.keys(played).map(name => `${name} ${percent(wins[name] ?? 0, played[name])}`).join(' ');
  const common = `${quantile(seconds, 0.1).toFixed(0)}/${quantile(seconds, 0.5).toFixed(0)}/${quantile(seconds, 0.9).toFixed(0)}s ties ${percent(ties, rounds)}`
    + `${unfinished ? ` UNFINISHED ${unfinished}` : ''} | wins ${winners} | seats ${seats.join('/')}`;
  const cost = `stuck ${(100 * stuck / botTicks).toFixed(1)}% ${(thinking / steps).toFixed(2)}ms`;
  if (arena === 'range') return `${common} | shots ${per('laser')} caught ${per('caught')} freed ${per('freed')} rounds with one ${percent(freeings, rounds)} on time ${percent(late, rounds)} grabs ${per('grab')} | ${cost}`;
  if (arena === 'court') return `${common} | touches ${per('touch')} smashes ${per('smash')} points ${per('point')} | ${cost}`;
  return `${common} | hits/ko ${(hits / outs).toFixed(1)} | ${share(how, outs)} | hooks ${per('hook')} grabs ${per('grab')} saves ${per('save')}`
    + ` crates ${per('pickup')} scatter ${per('scatter')} vortex ${per('vortex')} hammer ${per('hammer')} | aimed ${aimed.map(ticks => percent(ticks, total)).join('/')} | ${cost}`
    + ` avg ${average(seconds).toFixed(0)}s`;
}

const [, , arenas = '', levels = '', rounds = '80', child = ''] = process.argv;
if (child) {
  for (const level of levels.split(',') as Difficulty[]) {
    for (const who of PEOPLE) process.stdout.write(`${arenas.padEnd(7)}${level.padEnd(7)}${who.padEnd(7)}${measure(arenas as ArenaId, level, who, Number(rounds))}\n`);
  }
} else {
  const queue = ARENAS.filter(({ id, event }) => event !== 'playground' && (!arenas || arenas.split(',').includes(id)))
    .flatMap(({ id }) => (levels ? levels.split(',') : LEVELS).map(level => ({ id, level })));
  const output: string[] = [];
  const work = async (): Promise<void> => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const { id, level } = job;
      const place = output.push('') - 1;
      await new Promise<void>(done => {
        const part = fork(fileURLToPath(import.meta.url), [id, level, rounds, 'child'], { silent: true });
        part.stdout!.on('data', data => { output[place] += data; });
        part.stderr!.on('data', data => process.stderr.write(data));
        part.on('exit', () => done());
      });
    }
  };
  await Promise.all([1, 2, 3, 4].map(work));
  console.log(output.sort().join(''));
}
