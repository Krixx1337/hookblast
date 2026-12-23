import { createRound, step } from '../sim';
import { ARENAS } from '../sim/arenas';
import { rulesOf, type Rules } from '../sim/rules';
import type { ArenaId, BotId, Difficulty, EventId } from '../sim/types';

/**
 * Tries a mix before anybody builds it: npx tsx src/party/bots/mix.report.ts <event> <arena> [rules as JSON] [rounds] [difficulty]
 * It says whether a mix is broken, endless or unfair. Whether it is fun, only a person can say.
 */

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
/** Longer than any round should take. */
const LONGEST = 150 * 60;
const [, , event = '', arena = '', json = '{}', rounds = '40', difficulty = 'normal'] = process.argv;
const events: readonly EventId[] = ['dry', 'volley', 'fuse', 'football', 'catch', 'paint', 'playground'];
if (!events.includes(event as EventId) || !ARENAS.some(({ id }) => id === arena)) {
  console.error(`events: ${events.join(' ')}\narenas: ${ARENAS.map(({ id }) => id).join(' ')}`);
  process.exit(1);
}
const rules = JSON.parse(json) as Partial<Rules>;
const unknown = Object.keys(rules).filter(key => key !== 'crates' && !(key in rulesOf({ event: 'dry' })));
if (unknown.length) {
  console.error(`no such rules: ${unknown.join(' ')}\nrules: ${Object.keys(rulesOf({ event: 'dry' })).join(' ')}`);
  process.exit(1);
}

const seconds: number[] = [];
const seats = [0, 0, 0, 0];
const wins: Record<string, number> = {};
const seen: Record<string, number> = {};
const outs: Record<string, number> = {};
const add = (tally: Record<string, number>, key: string, by = 1) => { tally[key] = (tally[key] ?? 0) + by; };
let endless = 0;
let ties = 0;
let still = 0;

for (let seed = 1; seed <= Number(rounds); seed++) {
  const cast = BOTS.map((_, i) => BOTS[(i + seed) % 4]);
  const round = createRound({
    event: event as EventId, arena: arena as ArenaId, seed, difficulty: difficulty as Difficulty, rules, drivers: cast.map(bot => ({ kind: 'bot', bot })),
  });
  while (!round.over && round.tick < LONGEST) {
    step(round, []);
    if (round.players.every(({ velocity: { x, y } }) => Math.abs(x) + Math.abs(y) < 5)) still++;
    for (const other of round.events) {
      if (other.type === 'splash') add(outs, other.how);
      add(seen, other.type, other.type === 'break' ? other.blocks.length : 1);
    }
  }
  seconds.push((round.tick - round.startsAt) / 60);
  if (!round.over) endless++;
  else if (round.winners.length !== (round.rules.teams ? 2 : 1)) ties++;
  for (const seat of round.winners) {
    seats[seat]++;
    add(wins, cast[seat]);
  }
}

seconds.sort((a, b) => a - b);
const total = Number(rounds);
const at = (share: number) => Math.round(seconds[Math.floor((seconds.length - 1) * share)]);
const list = (tally: Record<string, number>, by: number, digits = 0) =>
  Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([key, value]) => `${key} ${(value / by).toFixed(digits)}`).join(', ') || 'none';
const allOuts = Object.values(outs).reduce((a, b) => a + b, 0);
console.log(`${event} on ${arena} ${json} | ${total} rounds, ${difficulty}`);
console.log(`length  ${at(0.1)} / ${at(0.5)} / ${at(0.9)} s (fast / middle / slow)`);
console.log(`never ended ${endless}   ties ${ties}   everyone standing still ${(100 * still / (seconds.reduce((a, b) => a + b, 0) * 60)).toFixed(1)}%`);
console.log(`splashes in %  ${list(outs, allOuts / 100)}`);
console.log(`wins by seat ${seats.join(' ')}   by bot ${list(wins, 1)}`);
console.log(`per round  ${list(seen, total, 1)}`);
