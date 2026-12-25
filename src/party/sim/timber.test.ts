import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '.';
import { block, mirror, type Place } from './arenas/arena';
import { box, gridOf, hanging, hung, mass, standing, tough } from './arenas/grid';
import { throwDisc } from './boomerangs';
import { explode } from './combat';
import { check, FLOOR, idle, only, room, run, setup } from './fixtures';
import { dropOf, holdersOf, loadOver } from './queries';
import type { State } from './state';
import { crumbleBlocks, damageBlocks } from './terrain';
import { CRUMBLE_TICKS, TIMBER, TILE } from './tuning';
import type { Block, RoundEvent } from './types';

const SIZE = { cols: 60, rows: 33.75 };
const { bamboo, both } = gridOf(SIZE);

/** A beam under the sky, and a deck of eight hanging from it on two bamboos of four. Its underside is 300 px above the floor. */
const ROOF = box('solid', 10, 0, 20, 2);
const TOP = 6 * TILE;
const hangingDeck: Place[] = [ROOF, ...bamboo(hanging(14, 2, 4), 1), ...bamboo(hanging(19, 2, 4), 1), ...hung(1, mass(13, 6, 8))];
const away = [vec(1500, 606), vec(1700, 606)];
const at = (round: State, col: number, row: number): Block => round.blocks.find(({ x, y }) => x === col * TILE && y === row * TILE)!;
const cut = (round: State, col: number, row: number, by?: number): Block[] => damageBlocks(round, [at(round, col, row)], vec(col * TILE + 16, row * TILE + 16), by);
const deckOf = (round: State): Block[] => round.blocks.filter(({ load }) => load === 1);
const phases = (events: readonly RoundEvent[]) => only(events, 'timber').map(({ load, phase }) => `${load} ${phase}`);
/** Cut both bamboos right above the deck and wait until it falls. */
function drop(round: State, by?: number): void {
  for (const col of [14, 19]) cut(round, col, 5, by);
  run(round, TIMBER.creak - 1);
}

describe('a load', () => {
  it('hangs on until the last stem is gone, creaks, and then falls as one piece', () => {
    const round = room(away, [FLOOR, ...hangingDeck]);
    cut(round, 14, 5, 0);
    expect(phases(run(round, 120))).toEqual([]);
    cut(round, 19, 5, 1);
    expect(only(round.events, 'timber')).toMatchObject([{ load: 1, phase: 'creak', by: 1, blocks: deckOf(round).map(({ id }) => id) }]);
    expect(phases(run(round, TIMBER.creak - 1))).toEqual([]);
    expect(deckOf(round).every(({ y }) => y === TOP)).toBe(true);
    expect(phases(run(round, 1))).toEqual(['1 fall']);
    run(round, 15);
    const heights = new Set(deckOf(round).map(({ y }) => y));
    expect(heights.size).toBe(1);
    expect([...heights][0]).toBeGreaterThan(TOP + 30);
    const events = run(round, 60);
    expect(phases(events)).toEqual(['1 land']);
    expect(only(events, 'break')).toMatchObject([{ by: 1, blocks: deckOf(round).map(({ id }) => id) }]);
    expect(round.blocks.some(({ falling, broken }) => falling && !broken)).toBe(false);
  });

  it('comes down wherever its bamboo is cut, with what is left of that', () => {
    const round = room(away, [FLOOR, ROOF, ...bamboo(hanging(14, 2, 4), 1), ...hung(1, mass(13, 6, 4))]);
    cut(round, 14, 2, 0);
    const [creak] = only(round.events, 'timber');
    expect(creak.blocks).toHaveLength(7);
    run(round, 120);
    expect(round.blocks.filter(({ broken }) => !broken)).toHaveLength(2);
  });

  it('is let go by a grenade, by crumbling and by a boomerang alike', () => {
    const ways: Record<string, (round: State) => void> = {
      grenade: round => explode(round, vec(14.5 * TILE, 4 * TILE), 0, 'grenade'),
      crumble: round => {
        crumbleBlocks(round, [at(round, 14, 3)]);
        run(round, CRUMBLE_TICKS);
      },
      boomerang: round => {
        const [thrower] = round.players;
        Object.assign(thrower, { position: vec(11 * TILE, 4 * TILE + 10), aim: vec(1, 0), charge: 1, weapon: 'boomerang' });
        throwDisc(round, thrower);
        run(round, 12, [{ ...idle }]);
      },
    };
    for (const [name, act] of Object.entries(ways)) {
      const round = room(away, [FLOOR, ROOF, ...bamboo(hanging(14, 2, 4), 1), ...hung(1, mass(13, 6, 4))]);
      act(round);
      expect(deckOf(round).every(({ creaksUntil }) => creaksUntil !== undefined), name).toBe(true);
      expect(round.timbers![0].by, name).toBe(name === 'crumble' ? undefined : 0);
    }
  });

  it('takes a standing bamboo down from the cut up', () => {
    const round = room(away, [box('solid', 0, 20, 60, 2), ...bamboo(standing(30, 13, 7))]);
    cut(round, 30, 18, 0);
    expect(only(round.events, 'timber')[0].blocks).toHaveLength(5);
    expect(at(round, 30, 19).creaksUntil).toBeUndefined();
    run(round, 90);
    expect(round.blocks.filter(({ kind, broken }) => kind === 'brittle' && !broken)).toEqual([]);
  });

  it('can carry another one, which goes along', () => {
    const chain = [ROOF, ...bamboo(hanging(14, 2, 2), 1), ...hung(1, mass(12, 4, 5)), ...bamboo(hanging(14, 5, 3), 2, 1), ...hung(2, mass(12, 8, 5))];
    const lower = room(away, [FLOOR, ...chain]);
    cut(lower, 14, 6, 0);
    expect(deckOf(lower).some(({ creaksUntil }) => creaksUntil)).toBe(false);
    expect(at(lower, 12, 8).creaksUntil).toBeDefined();
    const whole = room(away, [FLOOR, ...chain]);
    cut(whole, 14, 2, 0);
    expect(only(whole.events, 'timber')).toHaveLength(1);
    expect(only(whole.events, 'timber')[0].blocks).toHaveLength(14);
  });

  it('sets off another one when it breaks the stem of that on its way', () => {
    const round = room(away, [
      FLOOR, ROOF, ...bamboo(hanging(14, 2, 1), 1), ...hung(1, mass(13, 3, 4)),
      // A shelf on a post that sticks out under it.
      { ...box('brittle', 16, 10, 1, 1), stem: 2 }, ...hung(2, mass(17, 10, 4)),
    ]);
    cut(round, 14, 2, 1);
    expect(only(run(round, 100), 'timber').filter(({ load, phase }) => load === 2 && phase === 'creak')).toMatchObject([{ by: 1 }]);
  });

  it('may be solid, and shatters at the end all the same', () => {
    const round = room(away, [FLOOR, ROOF, ...bamboo(hanging(14, 2, 4), 1), { ...box('solid', 13, 6, 3, 2), load: 1 }]);
    cut(round, 14, 5, 0);
    run(round, 120);
    expect(deckOf(round).every(({ broken }) => broken)).toBe(true);
    check(round);
  });
});

describe('where it lands', () => {
  it('goes through foam and tough tiles alike, and shatters on what is firm', () => {
    const round = room(away, [FLOOR, ...hangingDeck, ...tough(mass(12, 12, 10)), ...mass(12, 15, 10)]);
    drop(round, 0);
    const events = run(round, 90);
    expect(phases(events)).toEqual(['1 fall', '1 land', '1 land', '1 land']);
    expect([12, 15].map(row => at(round, 16, row).broken)).toEqual([true, true]);
    expect(only(events, 'crack')).toEqual([]);
  });

  it('is gone in the water', () => {
    const round = room([vec(100, 606), vec(200, 606)], [block('solid', 0, 620, 320, 50), ...hangingDeck]);
    drop(round, 0);
    const events = run(round, 90);
    expect(only(events, 'timber').at(-1)).toMatchObject({ phase: 'land', position: { y: 672 } });
    expect(deckOf(round).every(({ broken }) => broken)).toBe(true);
  });
});

describe('people', () => {
  const HEAD = 16.5 * TILE;

  it('ride down on top, unhurt, and can jump off', () => {
    for (const jump of [false, true]) {
      const round = room([vec(HEAD, TOP - 14), vec(1500, 606)], [FLOOR, ...hangingDeck]);
      drop(round, 1);
      run(round, 20);
      expect(round.players[0].grounded).toBe(true);
      expect(round.players[0].position.y).toBeGreaterThan(TOP + 20);
      if (jump) {
        run(round, 1, [{ ...idle, jump: true }]);
        expect(round.players[0].velocity.y).toBeLessThan(-500);
      }
      expect(only(run(round, 120), 'splash')).toEqual([]);
      check(round);
    }
  });

  it('are crushed under it, for whoever cut it loose', () => {
    for (const by of [undefined, 0, 1]) {
      const round = room([vec(HEAD, 606), vec(1500, 606)], [FLOOR, ...hangingDeck]);
      drop(round, by);
      const [splash] = only(run(round, 90), 'splash');
      expect(splash).toMatchObject({ seat: 0, how: 'crush' });
      expect(splash.by).toBe(by === 1 ? 1 : undefined);
      expect(round.players[0].out).toBeDefined();
    }
  });

  it('are only pushed aside when it catches a shoulder, and left alone right beside it', () => {
    for (const x of [13 * TILE - 13, 13 * TILE - 2, 21 * TILE + 2, 21 * TILE + 15]) {
      const round = room([vec(x, 606), vec(1500, 606)], [FLOOR, ...hangingDeck]);
      drop(round, 1);
      expect(only(run(round, 90), 'splash'), `at ${x}`).toEqual([]);
      expect(Math.abs(round.players[0].position.x - x)).toBeLessThan(17);
      check(round);
    }
  });

  it('are pushed down in the air, and only crushed once they meet the floor', () => {
    const round = room([vec(HEAD, 260), vec(1500, 606)], [FLOOR, ...hangingDeck]);
    drop(round, 1);
    round.players[0].position = vec(HEAD, TOP + TILE + 40);
    round.players[0].velocity = vec(0, -900);
    run(round, 8);
    expect(round.players[0].out).toBeUndefined();
    check(round);
    expect(only(run(round, 90), 'splash')).toMatchObject([{ seat: 0, how: 'crush', by: 1 }]);
  });

  it('have time to walk out from under a corner', () => {
    const round = room([vec(14 * TILE, 606), vec(1500, 606)], [FLOOR, ...hangingDeck]);
    drop(round, 1);
    expect(only(run(round, 50, [{ ...idle, move: -1 }]), 'splash')).toEqual([]);
  });

  it('are not hurt by what fell too little to gather speed', () => {
    const round = room([vec(700, 626), vec(200, 626)], [box('solid', 0, 20, 60, 2), ...bamboo(standing(30, 13, 7))]);
    round.water = 1000;
    cut(round, 30, 19, 1);
    // Standing in the gap that was cut.
    round.players[0].position = vec(30.5 * TILE, 20 * TILE - 14);
    expect(only(run(round, 90), 'splash')).toEqual([]);
    expect(round.blocks.every(({ kind, broken }) => broken || kind === 'solid')).toBe(true);
    check(round);
  });

  it('just start again where nothing is deadly', () => {
    const round = room([vec(HEAD, 606), vec(1500, 606)], [FLOOR, ...hangingDeck], 'paint');
    drop(round, 1);
    expect(only(run(round, 90), 'splash')).toMatchObject([{ seat: 0, how: 'crush', by: 1 }]);
    expect(round.players[0].out).toBeUndefined();
    expect(round.players[0].crushedBy).toBeUndefined();
  });

  it('keep hanging on to it with their hook until it shatters', () => {
    const round = room([vec(HEAD, 380), vec(1500, 606)], [FLOOR, ...hangingDeck]);
    const hang = [{ ...idle, hook: true, aim: vec(0, -1) }];
    run(round, 12, hang);
    expect(round.players[0].hook.phase).toBe('attached');
    for (const col of [14, 19]) cut(round, col, 5, 1);
    run(round, TIMBER.creak + 6, hang);
    const [player] = round.players;
    expect(player.hookedTo).toBeDefined();
    expect(player.hook.position.y).toBeGreaterThan(TOP + TILE);
    run(round, 90, hang);
    expect(player.hookedTo).toBeUndefined();
  });

  it('are blamed on whoever cut it when it takes them into the water', () => {
    const round = room([vec(HEAD, TOP - 14), vec(100, 606)], [block('solid', 0, 620, 320, 50), ...hangingDeck]);
    drop(round, 1);
    expect(only(run(round, 120), 'splash')).toMatchObject([{ seat: 0, by: 1 }]);
  });
});

it('leaves crates and resting boomerangs on it and under it whole', () => {
  const round = room(away, [FLOOR, ...hangingDeck]);
  round.crates = [TOP - 20, 600].map((y, i) => ({ id: 900 + i, weapon: 'hammer', position: vec(16.5 * TILE, y), falling: false }));
  for (const [seat, y] of [TOP - 14, 606].entries()) {
    const player = round.players[seat];
    player.weapon = 'boomerang';
    throwDisc(round, player);
    Object.assign(round.shots[seat], { position: vec(18 * TILE, y), velocity: vec(), resting: true });
  }
  drop(round, 0);
  run(round, 180);
  expect(round.crates.map(({ position }) => Math.round(position.y))).toEqual([600, 600]);
  expect(round.shots.map(({ position, resting }) => [Math.round(position.y), resting])).toEqual([[606, true], [606, true]]);
});

it('gives the mirrored copy numbers of its own', () => {
  const one = [...bamboo(hanging(14, 2, 4), 1), ...hung(1, mass(13, 6, 4))];
  const pair = both(one);
  const numbers = (places: readonly Place[]) => new Set(places.flatMap(({ stem, load }) => [stem, load].filter(n => n !== undefined)));
  expect(numbers(pair).size).toBe(2 * numbers(one).size);
  expect(numbers(mirror({ blocks: pair, spawns: [] }, SIZE).blocks).size).toBe(numbers(pair).size);
  const round = room(away, [FLOOR, ROOF, ...pair]);
  cut(round, 14, 4, 0);
  expect(round.blocks.filter(({ creaksUntil }) => creaksUntil).every(({ x }) => x < 960)).toBe(true);
});

it('can be asked what hangs over a spot and what holds it', () => {
  const round = room(away, [FLOOR, ...hangingDeck]);
  const under = vec(16 * TILE, 606);
  expect(loadOver(round, under)).toMatchObject({ load: 1, state: 'hanging', gap: 592 - TOP - TILE });
  expect(loadOver(round, vec(1000, 606))).toBeUndefined();
  expect(holdersOf(round, 1).map(group => group.length)).toEqual([4, 4]);
  cut(round, 14, 3);
  expect(holdersOf(round, 1).map(group => group.length)).toEqual([4]);
  cut(round, 19, 3);
  expect(holdersOf(round, 1)).toEqual([]);
  expect(loadOver(round, under)?.state).toBe('creaking');
});

it('can be asked where a load will end up, and gets there', () => {
  const water = 672;
  const cases: [Place[], number, number][] = [
    [[FLOOR], 620, 0],
    [[FLOOR, ...mass(12, 12, 10), ...tough(mass(12, 15, 10))], 620, 16],
    // Eight thin floors use up its speed.
    [[FLOOR, ...[8, 9, 10, 11, 12, 13].flatMap(row => mass(12, row, 10))], 0, 0],
    [[block('solid', 0, 620, 320, 50)], water, 0],
  ];
  for (const [places, bottom, through] of cases) {
    const round = room([vec(100, 606), vec(200, 606)], [...places, ...hangingDeck]);
    const expected = dropOf(round, 1)!;
    if (bottom) expect(expected).toMatchObject({ y: bottom });
    if (through) expect(expected.through).toHaveLength(through);
    drop(round, 0);
    expect(dropOf(round, 1)!.y).toBe(expected.y);
    const lands = only(run(round, 120), 'timber').filter(({ phase }) => phase === 'land');
    expect(lands.at(-1)!.position.y).toBeCloseTo(expected.y, 3);
    expect(dropOf(round, 1)).toBeUndefined();
  }
});

it('takes the rest of its own trunk with it, and nothing under that', () => {
  const round = room(away, [FLOOR, box('solid', 10, 18, 20, 1), ...bamboo(tough(standing(16, 13, 5)), 1), ...hung(1, mass(13, 12, 7))]);
  expect(dropOf(round, 1)).toMatchObject({ y: 18 * TILE, through: [] });
  cut(round, 16, 13, 0);
  cut(round, 16, 13, 0);
  run(round, TIMBER.creak + 1);
  expect(at(round, 16, 17).broken).toBe(true);
  expect(deckOf(round).every(({ broken }) => !broken)).toBe(true);
  expect(only(run(round, 60), 'timber').at(-1)).toMatchObject({ phase: 'land', load: 1, position: { y: 18 * TILE } });
});

it('hangs again in the playground, where it was', () => {
  const round = room(away, [FLOOR, ...hangingDeck], 'playground');
  const before = round.blocks.map(({ id, x, y }) => ({ id, x, y }));
  drop(round, 0);
  run(round, 500);
  expect(round.blocks.map(({ id, x, y }) => ({ id, x, y }))).toEqual(before);
  expect(round.blocks.some(({ broken, falling, creaksUntil }) => broken || falling || creaksUntil !== undefined)).toBe(false);
  drop(round, 0);
  expect(phases(run(round, 90))).toContain('1 land');
});

it('plays on the same from a copy, at any moment', () => {
  const play = (copyAt?: number) => {
    let round = createRound(setup('dry', 'grove', 4)) as State;
    for (let i = 0; i < 160; i++) {
      if (i === 5) damageBlocks(round, round.blocks.filter(({ y, stem, tough: thick }) => y === TILE && stem !== undefined && !thick), vec(), 0);
      if (i === copyAt) round = structuredClone(round);
      step(round, []);
    }
    return round;
  };
  const straight = play();
  expect(straight.blocks.some(({ falling }) => falling)).toBe(true);
  for (const moment of [6, 30, 50, 60]) expect(play(moment)).toEqual(straight);
});
