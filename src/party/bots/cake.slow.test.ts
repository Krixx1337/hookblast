import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '../sim';
import { block, deck } from '../sim/arenas/arena';
import { only, room, run } from '../sim/fixtures';
import { CAKE_RULES } from '../shell/variants';
import { crumbleBlocks } from '../sim/terrain';
import { CRUMBLE_TICKS } from '../sim/tuning';
import type { BotId } from '../sim/types';
import { mindOf } from './mind';

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
const SEEDS = Array.from({ length: 16 }, (_, i) => i);
const BASE = block('solid', 100, 600, 1200);

/** Seat 0 is a bot, on two floors with one above the other. Seat 1 does nothing. */
function pair(seed: number, bot: { x: number; y: number }, rival: { x: number; y: number }, tough = false) {
  const round = room([bot, rival], [...deck(100, 376, 1184).map(place => ({ ...place, tough })), BASE]);
  Object.assign(round.setup, { seed, difficulty: 'hard' });
  round.players[0].driver = { kind: 'bot', bot: BOTS[seed % 4] };
  return round;
}
const share = (yes: (seed: number) => boolean) => SEEDS.filter(yes).length / SEEDS.length;

describe('a bot with floor below', () => {
  it('drops a floor calmly, without a rescue', () => {
    expect(share(seed => {
      const round = pair(seed, vec(500, 450), vec(1200, 585));
      round.players[0].grounded = false;
      let panicked = false;
      for (let i = 0; i < 25; i++) {
        run(round, 1);
        panicked ||= mindOf(round, 0).saving;
      }
      return !panicked;
    })).toBe(1);
  });

  it('steps off floor that shakes, when some that holds is near', () => {
    expect(share(seed => {
      const round = pair(seed, vec(500, 361), vec(1200, 585));
      run(round, 10);
      const { x } = round.players[0].position;
      crumbleBlocks(round, round.blocks.filter(tile => tile.kind === 'brittle' && Math.abs(tile.x + 16 - x) < 48));
      run(round, CRUMBLE_TICKS + 10);
      return round.players[0].position.y < 376;
    })).toBeGreaterThan(0.8);
  });
});

it.each([['one hit', false], ['two hits', true]])('bots shoot the floor out from under somebody right above them: %s', (_, tough) => {
  expect(share(seed => {
    const round = pair(seed, vec(600, 585), vec(620, 361), tough);
    const events = run(round, 900);
    return only(events, 'break').some(({ by }) => by === 0) && round.players[1].position.y > 376;
  })).toBeGreaterThan(0.7);
});

it('bots play every floor of Layer Cake, and somebody climbs back up', () => {
  const seen = new Set<number>();
  let climbs = 0;
  for (let seed = 0; seed < 6; seed++) {
    const round = createRound({
      event: 'dry', arena: 'cake', rules: CAKE_RULES, seed, difficulty: 'normal', drivers: BOTS.map(bot => ({ kind: 'bot', bot })),
    });
    const last = round.players.map(({ position }) => position.y);
    while (!round.over && round.tick < 5000) {
      step(round, []);
      for (const { seat, grounded, out, position } of round.players) {
        if (!grounded || out) continue;
        if (position.y < last[seat] - 150) climbs++;
        seen.add(Math.round((position.y + 15) / 32));
        last[seat] = position.y;
      }
    }
    expect(round.over).toBe(true);
  }
  expect([...seen].sort((a, b) => a - b)).toEqual([8, 15, 22, 29]);
  expect(climbs).toBeGreaterThan(6);
});

it('bots play the same round of Layer Cake again from the same setup', () => {
  const [a, b] = [1, 2].map(() => createRound({
    event: 'dry', arena: 'cake', rules: CAKE_RULES, seed: 5, difficulty: 'hard', drivers: BOTS.map(bot => ({ kind: 'bot', bot })),
  }));
  for (let i = 0; i < 2000; i++) {
    step(a, []);
    step(b, []);
  }
  expect(b).toEqual(a);
  expect(a.blocks.some(({ crumbleAt }) => crumbleAt !== undefined)).toBe(true);
});
