import { describe, expect, it } from 'vitest';
import { createRound, step } from '../sim';
import { idle, only } from '../sim/fixtures';
import { freeze } from '../sim/ice';
import type { State } from '../sim/state';
import type { BotId, RoundEvent } from '../sim/types';

const BOTS: readonly BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
const bonk = { loadout: [{ weapon: 'hammer', mod: 'freeze' }], endless: true, crates: false } as const;

describe('bots and ice', () => {
  it('sit still while frozen, and get going again', () => {
    const round = createRound({ event: 'dry', arena: 'pier', seed: 4, difficulty: 'normal', drivers: BOTS.map(bot => ({ kind: 'bot', bot })), rules: { ...bonk } }) as State;
    while (round.tick < round.startsAt + 60) step(round, []);
    const [bot] = round.players;
    freeze(round, bot, 1);
    const during: RoundEvent[] = [];
    while (!bot.out) {
      step(round, []);
      // In the tick it thaws it may already act again.
      if (!bot.ice) break;
      during.push(...round.events);
    }
    expect(only(during, 'fire').filter(({ seat }) => seat === 0)).toEqual([]);
  });

  it('go for somebody frozen, but never all of them at once', () => {
    let smashed = 0;
    let crowd = 0;
    const rounds = 24;
    for (let seed = 0; seed < rounds; seed++) {
      const round = createRound({ event: 'dry', arena: 'pier', seed, difficulty: 'normal', drivers: BOTS.map((bot, i) => (i ? { kind: 'bot', bot } : { kind: 'human' })), rules: { ...bonk } }) as State;
      const step1 = () => step(round, [idle]);
      while (round.tick < round.startsAt + 30) step1();
      const [person, ...bots] = round.players;
      const { x, y } = person.position;
      bots.forEach((bot, i) => { bot.position = { x: x + [-150, 150, 200][i], y }; });
      person.warmUntil = 0;
      freeze(round, person, 1);
      const by = new Set<number>();
      while (person.ice && !person.ice.smashed && !person.out) {
        step1();
        for (const hit of only(round.events, 'hit')) if (hit.seat === 0) by.add(hit.by);
      }
      smashed += Number(by.size > 0);
      crowd += Number(by.size > 2);
    }
    expect(smashed / rounds).toBeGreaterThan(0.3);
    expect(crowd).toBe(0);
  });
});
