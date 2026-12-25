import { createCharacterState, distance, vec, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '../sim';
import { block, type Place } from '../sim/arenas/arena';
import { discOf, type Disc } from '../sim/boomerangs';
import { gridOf, hanging, hung, mass } from '../sim/arenas/grid';
import { FLOOR, idle, only, room, run } from '../sim/fixtures';
import { rulesOf, type Rules } from '../sim/rules';
import type { State } from '../sim/state';
import { damageBlocks } from '../sim/terrain';
import type { BotId, Difficulty } from '../sim/types';
import { deal, equip } from '../sim/weapons';
import { mindOf } from './mind';
import { RANGES } from './temper';
import { tossOf } from './toss';

const { bamboo } = gridOf({ cols: 60, rows: 33.75 });
const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
const MODE = { loadout: ['boomerang'], endless: true, strike: 'out', crates: undefined } satisfies Partial<Rules>;
const SEEDS = Array.from({ length: 24 }, (_, i) => i);
const MANY = Array.from({ length: 48 }, (_, i) => i);
const share = (yes: (seed: number) => boolean) => SEEDS.filter(yes).length / SEEDS.length;

/** Seat 0 is a bot with a boomerang. Everybody else does nothing. */
function alone(seed: number, positions: readonly Vec2[], difficulty: Difficulty = 'normal', places: readonly Place[] = [FLOOR]): State {
  const round = room(positions, places);
  Object.assign(round, { rules: { ...rulesOf({ event: 'dry' }), ...MODE } });
  Object.assign(round.setup, { seed, difficulty });
  round.players[0].driver = { kind: 'bot', bot: BOTS[seed % 4] };
  deal(round);
  return round;
}

const dropped = (round: State, position: Vec2): Disc =>
  ({ id: round.nextId++, kind: 'boomerang' as const, owner: 0, position, velocity: vec(), age: 60, charge: 0.5, turnAt: 40, bounces: 0, struck: [], resting: true });

/** Gives seat 0 the most or the least it can roll of one thing. */
function taste(round: State, trait: 'curve' | 'orbit', end: 'low' | 'high'): void {
  const mind = mindOf(round, 0);
  mind.style = { ...mind.style, likes: { ...mind.style.likes, [trait]: RANGES[trait][end] } };
}

/** It is out there, so not in the hand of whoever owns it. */
function leave(round: State, disc: Disc): void {
  round.shots.push(disc);
  round.players[disc.owner].hand = 0;
}

it('bots cut down somebody who just stands there', () => {
  expect(share(seed => {
    const round = alone(seed, [vec(500, 606), vec(1000, 606)]);
    return only(run(round, 900), 'splash').some(({ seat, how }) => seat === 1 && how === 'cut');
  })).toBeGreaterThan(0.8);
});

it('bots only let go on purpose', () => {
  for (const seed of SEEDS) {
    const round = alone(seed, [vec(500, 606), vec(1000, 606)]);
    for (let i = 0; i < 600 && !round.over; i++) {
      // Hits, and falls from high up.
      if (i % 90 === 45) Object.assign(round.players[0], { velocity: vec(200, -500), hitAt: round.tick });
      if (only(run(round, 1), 'fire').length) expect(tossOf(mindOf(round, 0)).winding).toBe(false);
    }
  }
});

describe('a dropped boomerang', () => {
  it('gets called when the way is clear', () => {
    for (const seed of SEEDS) {
      const round = alone(seed, [vec(500, 606), vec(1700, 606)]);
      leave(round, dropped(round, vec(1000, 606)));
      const actions = only(run(round, 120), 'boomerang').map(({ action }) => action);
      expect(actions[0]).toBe('recall');
      expect(actions).toContain('catch');
    }
  });

  it('gets fetched from behind something', () => {
    expect(share(seed => {
      const round = alone(seed, [vec(500, 606), vec(1850, 606)], 'normal', [FLOOR, block('solid', 700, 500, 64, 120)]);
      leave(round, dropped(round, vec(790, 606)));
      run(round, 180);
      return !discOf(round, 0)?.resting;
    })).toBeGreaterThan(0.7);
  });
});

it('bots see one coming, the better ones more often', () => {
  const lives = (difficulty: Difficulty) => share(seed => {
    const round = alone(seed, [vec(500, 606), vec(1700, 606), vec(1800, 606)], difficulty);
    // Nothing in hand, so that dodging is all it has.
    const gone: Disc = { ...dropped(round, vec(60, 300)), resting: false, turnAt: Infinity };
    leave(round, gone);
    // Past the first hop everybody makes.
    run(round, 70);
    round.players[1].aim = vec(-1, 0);
    const thrown: Disc = { ...dropped(round, vec(1150, 606)), owner: 1, velocity: vec(-1100, 0), age: 10, turnAt: 70, resting: false };
    round.shots.push(thrown);
    run(round, 45);
    return !round.players[0].out;
  });
  expect(lives('hard')).toBeGreaterThan(0.6);
  expect(lives('easy')).toBeLessThan(lives('hard'));
});

it.each(['paint', 'football'] as const)('bots know what to do with one from a crate in %s', event => {
  const rounds = 12;
  let throws = 0;
  for (let seed = 0; seed < rounds; seed++) {
    const round = createRound({
      event, arena: event === 'paint' ? 'canvas' : 'pitch', seed, difficulty: 'normal', drivers: BOTS.map(bot => ({ kind: 'bot', bot })),
    }) as State;
    run(round, round.startsAt + 60);
    for (const player of round.players) equip(player, 'boomerang');
    throws += only(run(round, 600), 'fire').filter(({ weapon }) => weapon === 'boomerang').length;
  }
  expect(throws).toBeGreaterThan(rounds * 4);
});

it.each(['easy', 'normal', 'hard'] as const)('bots on %s finish a round in Bamboo Grove, the same way every time', difficulty => {
  for (let seed = 0; seed < 4; seed++) {
    const [a, b] = [1, 2].map(() => createRound({
      event: 'dry', arena: 'grove', seed, difficulty, rules: { ...MODE, crates: false }, drivers: BOTS.map(bot => ({ kind: 'bot', bot })),
    }));
    while (!a.over && a.tick < 90 * 60) {
      step(a, []);
      step(b, []);
    }
    expect(a.over).toBe(true);
    expect(b).toEqual(a);
  }
});

describe('up close and on the way in', () => {
  /** Seat 1 throws at the bot from the side, once everybody has found their feet. What the bot made of it. */
  function thrownAt(seed: number, difficulty: Difficulty, away: number): { alive: boolean; parried: boolean } {
    const round = alone(seed, [vec(700, 606), vec(700 + away, 606)], difficulty);
    run(round, 70);
    Object.assign(round.players[0], createCharacterState(vec(700, 606)));
    Object.assign(round.players[1], createCharacterState(vec(700 + away, 606)), { aim: vec(-1, 0), charge: undefined });
    leave(round, { ...dropped(round, vec(700 + away, 606)), owner: 1, charge: 1, velocity: vec(-1420, 0), age: 0, turnAt: 54, resting: false });
    const events = run(round, 50, [undefined, { ...idle, aim: vec(-1, 0) }]);
    return { alive: !round.players[0].out, parried: only(events, 'boomerang').some(({ seat, action }) => seat === 0 && action === 'parry') };
  }

  it('the better they are, the more often they parry, and never always', () => {
    const [easy, normal, hard] = (['easy', 'normal', 'hard'] as const).map(level => MANY.filter(seed => thrownAt(seed, level, 750).parried).length / MANY.length);
    expect(easy).toBeLessThan(0.12);
    expect(normal).toBeGreaterThan(easy);
    expect(normal).toBeLessThan(0.6);
    expect(hard).toBeGreaterThan(normal);
    expect(hard).toBeLessThan(0.95);
  });

  it('a throw from mid-range at a normal bot can go either way', () => {
    const lives = MANY.filter(seed => thrownAt(seed, 'normal', 600).alive).length / MANY.length;
    expect(lives).toBeGreaterThan(0.3);
    expect(lives).toBeLessThan(0.95);
  });

  it('nobody dodges what they had no time to see', () => {
    // Four ticks away.
    expect(MANY.filter(seed => thrownAt(seed, 'normal', 150).parried)).toEqual([]);
  });

  it('they slash whoever comes too close', () => {
    expect(share(seed => {
      const round = alone(seed, [vec(500, 606), vec(1700, 606)]);
      // Long past the start, where nobody goes for anybody yet.
      round.tick += 600;
      run(round, 40);
      const [bot, rival] = round.players;
      // Both on the floor: in the middle of a jump it would sail past.
      Object.assign(bot, createCharacterState(vec(700, 606)), { charge: undefined, trigger: 'up' });
      Object.assign(rival, createCharacterState(vec(770, 606)));
      return only(run(round, 90), 'splash').some(({ seat, trick }) => seat === 1 && trick === 'slash');
    })).toBeGreaterThan(0.7);
  });

  it('they step in on an empty hand, and back off with one', () => {
    const gap = (mine: number, theirs: number) => MANY.reduce((sum, seed) => {
      const round = alone(seed, [vec(900, 606), vec(1080, 606)]);
      round.tick += 600;
      // Time to think about it.
      tossOf(mindOf(round, 0)).rushAt = round.tick;
      // Both lie where nobody can call them.
      if (!mine) leave(round, { ...dropped(round, vec(60, 300)), resting: false, turnAt: Infinity, velocity: vec(0, -1) });
      if (!theirs) leave(round, { ...dropped(round, vec(1860, 300)), owner: 1, resting: false, turnAt: Infinity, velocity: vec(0, -1) });
      run(round, 40);
      return sum + (round.players[1].out ? 0 : distance(round.players[0].position, round.players[1].position)) / MANY.length;
    }, 0);
    expect(gap(1, 0)).toBeLessThan(gap(0, 1) - 60);
  });
});

it('bots keep it circling when somebody is close, the keen ones more often', () => {
  const circles = (keen: 'low' | 'high') => MANY.filter(seed => {
    const round = alone(seed, [vec(900, 606), vec(1100, 606)]);
    taste(round, 'orbit', keen);
    round.tick += 400;
    leave(round, { ...dropped(round, vec(500, 560)), resting: false, returning: true, turnAt: 60, velocity: vec(1200, 0) });
    return only(run(round, 60), 'boomerang').some(({ action }) => action === 'orbit');
  }).length / MANY.length;
  expect(circles('high')).toBeGreaterThan(0.5);
  expect(circles('low')).toBeLessThan(circles('high'));
});

it('bots throw curves on purpose, those who like them and are quick enough', () => {
  const curves = (keen: 'low' | 'high', difficulty: Difficulty) => MANY.filter(seed => {
    const round = alone(seed, [vec(500, 606), vec(1000, 606)], difficulty, [FLOOR, block('solid', 740, 520, 40, 100)]);
    taste(round, 'curve', keen);
    for (let i = 0; i < 700 && !round.over; i++) {
      run(round, 1);
      if (round.shots.some(({ curve }) => curve && Math.abs(curve) > 0.2)) return true;
    }
    return false;
  }).length / MANY.length;
  const keen = curves('high', 'hard');
  expect(keen).toBeGreaterThan(0.25);
  expect(keen).toBeGreaterThan(curves('low', 'hard') * 3);
  // Too slow a wrist, and never by accident either.
  expect(curves('high', 'easy')).toBeLessThan(0.1);
});

it('bots set off a bomb next to somebody, not next to nobody', () => {
  const lit = (x: number, y: number) => share(seed => {
    const round = alone(seed, [vec(300, 606), vec(x, y)]);
    round.tick += 400;
    leave(round, { ...dropped(round, vec(500, 500)), resting: false, mod: 'bomb', turnAt: 54, age: 10, velocity: vec(1300, 0) });
    const blast = only(run(round, 40), 'blast')[0];
    return !!blast && distance(blast.position, vec(x, y)) < 230;
  });
  expect(lit(900, 606)).toBeGreaterThan(0.7);
  expect(lit(900, 100)).toBe(0);
});

describe('things lying about', () => {
  it('a boomerang nobody fetches gets stolen', () => {
    expect(share(seed => {
      const round = alone(seed, [vec(500, 606), vec(1800, 606)]);
      round.tick += 400;
      leave(round, { ...dropped(round, vec(800, 606)), owner: 1, stray: true });
      return only(run(round, 400), 'boomerang').some(({ seat, action }) => seat === 0 && action === 'steal');
    })).toBeGreaterThan(0.5);
  });

  it('so does a crate with a modifier in it', () => {
    expect(share(seed => {
      const round = alone(seed, [vec(500, 606), vec(1800, 606)]);
      round.crates.push({ id: round.nextId++, weapon: 'boomerang', mod: 'big', position: vec(850, 600), falling: false });
      return only(run(round, 500), 'pickup').some(({ seat, mod }) => seat === 0 && mod === 'big');
    })).toBeGreaterThan(0.5);
  });
});

describe('bamboo', () => {
  const pole = (x: number, y: number, rows: number, more: Partial<Place> = {}) => Array.from({ length: rows }, (_, i) => ({ ...block('brittle', x, y + i * 32, 32, 32), ...more }));

  it('gets cut when it is in the way', () => {
    expect(share(seed => {
      // From floor to ceiling, with everybody on the other side.
      const round = alone(seed, [vec(500, 606), vec(1300, 606)], 'normal', [FLOOR, block('solid', 0, 204, 1920, 32), ...pole(700, 236, 12)]);
      return only(run(round, 600), 'break').some(({ by }) => by === 0);
    })).toBeGreaterThan(0.8);
  });

  it('they get out from under what creaks, if they notice in time', () => {
    const lives = (difficulty: Difficulty) => share(seed => {
      const round = alone(seed, [vec(960, 606), vec(100, 606)], difficulty, [
        FLOOR, block('solid', 700, 0, 520, 32), ...pole(960, 32, 4, { stem: 1 }), ...Array.from({ length: 5 }, (_, i) => ({ ...block('brittle', 880 + i * 32, 160, 32, 32), load: 1 })),
      ]);
      round.tick += 100;
      damageBlocks(round, round.blocks.filter(({ stem }) => stem === 1), vec(960, 60), 1);
      run(round, 120);
      return !round.players[0].out;
    });
    expect(lives('hard')).toBeGreaterThan(0.8);
    expect(lives('easy')).toBeLessThanOrEqual(lives('hard'));
  });

  it('they cut it loose on whoever stands under it', () => {
    const loose = (x: number) => MANY.reduce((sum, seed) => {
      const round = alone(seed, [vec(400, 606), vec(x, 606)], 'hard', [
        FLOOR, block('solid', 700, 0, 520, 32), ...bamboo(hanging(30, 1, 8), 1), ...hung(1, mass(28, 9, 5)),
      ]);
      // One that likes curves throws those instead.
      taste(round, 'curve', 'low');
      return sum + only(run(round, 500), 'timber').filter(({ phase, by }) => phase === 'creak' && by === 0).length;
    }, 0);
    expect(loose(960)).toBeGreaterThan(MANY.length * 0.2);
    // Nobody there, nothing to cut.
    expect(loose(1500)).toBe(0);
  });
});
