/**
 * Finds the moments worth filming for the README: bots play many rounds without a screen, and every few seconds of them
 * get a score for how much happens close together. `npx tsx scripts/readme/scout.ts joust 80 4` plays 80 seeds of a mode
 * and prints its best four-second takes, ready to paste into `takes.ts`. A fifth word, say `balloon`, asks for that; balloons put a person in the first seat.
 */
import type { Round, RoundEvent } from '../../src/party/sim/types';
import { MODES, type MatchMode } from '../../src/party/shell/match';
import { open } from './takes';

/** What one tile of the README shows of the world. */
const FRAME = { width: 1060, height: 596 };

interface Moment { tick: number; x: number; y: number; worth: number; what: string }

/** How much somebody who never played would enjoy seeing it. */
function worthOf(event: RoundEvent): [number, string] | undefined {
  switch (event.type) {
    case 'splash': return [event.by !== undefined && event.by !== event.seat ? 12 : 4, `splash:${event.how}`];
    case 'smash': return [7, 'smash'];
    case 'freeze': return [4, 'freeze'];
    case 'bang': return [12, 'bang'];
    case 'point': return [12, 'point'];
    case 'caught': return [7, 'caught'];
    case 'lodge': return event.victim === undefined ? [0.5, 'stuck'] : [9, 'pinned'];
    case 'timber': return event.phase === 'land' ? [6, 'timber'] : [1.5, 'creak'];
    case 'boomerang': return event.action === 'parry' ? [6, 'parry'] : event.action === 'clash' ? [4, 'clash'] : undefined;
    case 'blast': return [event.weapon === 'balloon' ? 3.5 : 2.5, event.weapon === 'balloon' ? 'balloon' : 'blast'];
    case 'break': return [Math.min(5, 1 + event.blocks.length * 0.5), 'break'];
    case 'tag': return [5, 'tag'];
    case 'touch': return [event.smash ? 5 : 1, event.smash ? 'spike' : 'touch'];
    case 'paint': return [Math.min(4, event.edges.length * 0.25), 'paint'];
    case 'beam': return [1.2, 'beam'];
    default: return undefined;
  }
}

function momentsOf(round: Round, advance: () => void): Moment[] {
  const moments: Moment[] = [];
  while (!round.over && round.tick < 90 * 60) {
    advance();
    for (const event of round.events) {
      if (event.type === 'hit' || event.type === 'fling') {
        const { position } = round.players[event.type === 'hit' ? event.seat : event.victim];
        const power = event.type === 'hit' ? event.power : event.speed;
        if (power > 420) moments.push({ tick: round.tick, ...position, worth: Math.min(5, power / 260), what: event.type });
        continue;
      }
      const worth = worthOf(event);
      if (worth && 'position' in event) moments.push({ tick: round.tick, x: event.position.x, y: event.position.y, worth: worth[0], what: worth[1] });
      else if (event.type === 'beam') moments.push({ tick: round.tick, ...event.points[event.points.length - 1], worth: worth![0], what: 'beam' });
    }
  }
  return moments;
}

const [asked = 'all', seeds = '40', seconds = '4', most = '4', wanted] = process.argv.slice(2);
const length = Number(seconds) * 60;
for (const mode of asked === 'all' ? MODES : [asked as Exclude<MatchMode, 'quick'>]) {
  const takes: { worth: number; line: string; seed: number }[] = [];
  for (let seed = 1; seed <= Number(seeds); seed++) {
    const { round, advance } = open({ mode, seed, person: wanted === 'balloon' });
    // Looking for one thing, say `balloon`, makes it count for a lot more.
    const moments = momentsOf(round, advance).map((one) => (one.what === wanted ? { ...one, worth: one.worth * 8 } : one));
    let best: (typeof takes)[number] | undefined;
    for (let from = round.startsAt; from < round.tick - length * 0.7; from += 20) {
      const inside = moments.filter(({ tick }) => tick >= from + 12 && tick < from + length - 24);
      if (!inside.length) continue;
      let x = 960;
      let y = 540;
      let near = inside;
      for (let pass = 0; pass < 4; pass++) {
        const total = near.reduce((sum, { worth }) => sum + worth, 0) || 1;
        x = near.reduce((sum, one) => sum + one.x * one.worth, 0) / total;
        y = near.reduce((sum, one) => sum + one.y * one.worth, 0) / total;
        near = inside.filter((one) => Math.abs(one.x - x) < FRAME.width * 0.46 && Math.abs(one.y - y) < FRAME.height * 0.46);
      }
      // Ten small things aren't better than two great ones, and something should happen in every second.
      const beats = new Set(near.map(({ tick }) => Math.floor((tick - from) / 30))).size / (length / 30);
      const kinds = new Set(near.map(({ what }) => what)).size;
      const worth = near.reduce((sum, one) => sum + one.worth, 0) * (0.5 + beats * 0.5) * (1 + kinds * 0.06);
      if (!best || worth > best.worth) {
        const tally: Record<string, number> = {};
        for (const { what } of near) tally[what] = (tally[what] ?? 0) + 1;
        best = { worth, seed, line: `{ mode: '${mode}', seed: ${seed}, from: ${from}, x: ${Math.round(x)}, y: ${Math.round(y)} }  // ${round.setup.arena} ${worth.toFixed(0)} ${Object.entries(tally).map(([k, v]) => `${k}${v > 1 ? `x${v}` : ''}`).join(' ')}` };
      }
    }
    if (best) takes.push(best);
  }
  console.log(takes.sort((a, b) => b.worth - a.worth).slice(0, Number(most)).map(({ line }) => line).join('\n'));
}
