import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { ARENAS, createRound, step } from '.';
import { block } from './arenas/arena';
import { explode, hit } from './combat';
import { EVENTS } from './events';
import { stepCrates } from './crates';
import { layoutsOf } from './explore';
import { check, FLOOR, idle, only, room, run, setup, shoot } from './fixtures';
import { PARTY } from './physics';
import { LEGACY_TWISTS, over, physicsOf, problemWith, rulesOf } from './rules';
import { addShot, type State } from './state';
import { crumbleBlocks, damageBlocks } from './terrain';
import { CRATE, CRUMBLE_TICKS, DRY_GRENADE, DRY_HAMMER, LOW_GRAVITY, TILE, TIMBER } from './tuning';
import type { BotId, EventId, WeaponId } from './types';
import { deal, WEAPONS } from './weapons';

/** Everything should work with everything, so a new mode or block gets the rest for free. */

const EVENT_IDS = Object.keys(EVENTS) as EventId[];
const BOTS: readonly BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
const floor = [FLOOR];

it('ends with every goal that fits, in every event, between bots', () => {
  const goals = (['nothing', 'splashes', 'held', 'paint'] as const).map(counts => ({ goal: { counts, seconds: 4, golden: 1 } }));
  for (const event of EVENT_IDS) {
    for (const teams of [false, true]) {
      for (const goal of goals) {
        // Half of them with a moment away after falling in.
        const rules = { ...goal, teams, ...(teams && { deadly: false, away: 60 }) };
        if (event === 'playground' || problemWith(event, rules)) continue;
        const round = createRound({ ...setup(event, ARENAS.find(arena => arena.event === event)!.id), rules, drivers: BOTS.map(bot => ({ kind: 'bot', bot })) });
        while (!round.over && round.tick < round.startsAt + 5 * 60 + 5) step(round, []);
        expect(round.over, `${event} ${goal.goal.counts} ${teams}`).toBe(true);
      }
    }
  }
});

describe.each(EVENT_IDS)('%s', event => {
  it('freezes whoever touches frost, and lets them go again', () => {
    const round = room([vec(500, 605), vec(900, 605)], floor, event);
    round.frost = [{ id: round.nextId++, x: 880, y: 560, width: 64, height: 64 }];
    // Whoever has it is too hot to freeze.
    if (event === 'fuse') round.bomb = { holder: 0, fuse: 900, fuseMax: 900, cooldown: 0 };
    expect(only(run(round, 5), 'freeze').map(({ seat }) => seat)).toEqual([1]);
    round.frost = [];
    run(round, round.rules.freeze.ticks + 5);
    expect(round.players[1].ice).toBeUndefined();
  });

  it('lets players fall more slowly inside a low-gravity area', () => {
    const round = room([vec(500, 300), vec(900, 300)], floor, event);
    round.areas = [{ id: round.nextId++, x: 500, y: 300, radius: 150, change: LOW_GRAVITY }];
    run(round, 10);
    check(round);
    expect(round.players[0].position.y).toBeLessThan(round.players[1].position.y);
  });

  it('has blocks that crack, break and crumble', () => {
    const tiles = [0, 1, 2, 3].map(i => ({ ...block('brittle', 900 + i * TILE, 200, TILE), tough: true }));
    const round = room([{ x: 100, y: 605 }, { x: 200, y: 605 }, { x: 1700, y: 605 }, { x: 1800, y: 605 }], [...floor, ...tiles], event);
    const tile = round.blocks[2];
    explode(round, { x: tile.x + 16, y: tile.y - 2 }, 0, 'grenade');
    expect(tile).toMatchObject({ cracked: true, broken: false });
    explode(round, { x: tile.x + 16, y: tile.y - 2 }, 0, 'grenade');
    expect(tile.broken).toBe(true);
    const loose = block('brittle', 300, 200, TILE * 4);
    round.blocks.push({ ...loose, id: 99, broken: false });
    crumbleBlocks(round, round.blocks.slice(-1));
    expect(only(run(round, CRUMBLE_TICKS + 1), 'break').some(({ blocks }) => blocks.includes(99))).toBe(true);
  });

  it('drops timber on whoever stands under it, once nothing holds it', () => {
    const load = Array.from({ length: 5 }, (_, i) => ({ ...block('brittle', 300 + i * TILE, 260, TILE), load: 1 }));
    const round = room([{ x: 380, y: 605 }, { x: 700, y: 605 }, { x: 1700, y: 605 }, { x: 1800, y: 605 }], [...floor, { ...block('brittle', 364, 228, TILE), stem: 1 }, ...load], event);
    damageBlocks(round, [round.blocks[1]], { x: 380, y: 244 }, 2);
    // Kept in place, whatever this event does with players.
    const events = [...round.events];
    for (let i = 0; i < TIMBER.creak + 60; i++) {
      if (!only(events, 'splash').length) round.players[0].position = { x: 380, y: 606 };
      events.push(...run(round, 1));
      check(round);
    }
    expect(only(events, 'timber').map(({ phase }) => phase)).toEqual(['creak', 'fall', 'land']);
    expect(only(events, 'splash')[0]).toMatchObject({ seat: 0, how: 'crush', by: 2 });
    expect(round.players[0].out !== undefined).toBe(round.rules.deadly);
    expect(round.blocks.filter(({ load }) => load).every(({ broken }) => broken)).toBe(true);
  });
});

describe('starts', () => {
  it.each(ARENAS)('has room for two against two on $id', ({ id }) => {
    for (let seed = 0; seed < 8; seed++) {
      const { players, size } = createRound(setup('volley', id, seed));
      expect(players.map(({ position }) => position.x < size.width / 2)).toEqual([true, true, false, false]);
    }
  });

  it('puts whoever falls in back on floor, where water is not deadly', () => {
    const round = createRound(setup('paint', 'raft')) as State;
    round.tick = round.startsAt;
    round.players[1].position = vec(960, 1070);
    const [splash] = only(run(round, 1), 'splash');
    expect(splash.seat).toBe(1);
    expect(round.players[1].out).toBeUndefined();
    expect(round.players[1].position).toEqual(round.spawns[1]);
  });
});

it('plays Bomb Tag on a cake that falls apart, down to one', () => {
  for (const seed of [1, 2, 3]) {
    const round = createRound({ ...setup('fuse', 'cake', seed), drivers: BOTS.map(bot => ({ kind: 'bot', bot })) }) as State;
    let crumbled = 0;
    while (!round.over && round.tick < 60 * 60) {
      step(round, []);
      crumbled += only(round.events, 'crumble').length;
    }
    expect(round.winners).toHaveLength(1);
    if (round.tick > 1100) expect(crumbled).toBeGreaterThan(0);
  }
});

it.each(ARENAS.filter(({ id }) => createRound(setup('dry', id)).water === undefined))('floods $id for Last One Dry, which has no water of its own', ({ id }) => {
  const round = createRound(setup('dry', id)) as State;
  while (!round.over && round.tick < 60 * 60) {
    step(round, []);
    check(round);
  }
  expect(round.over).toBe(true);
  expect(round.players.filter(({ out }) => out).length).toBeGreaterThanOrEqual(3);
  run(round, 120);
  check(round);
});

describe('switches', () => {
  const near = [{ x: 500, y: 605 }, { x: 560, y: 605 }];
  const turned = (rules: State['setup']['rules'], event: EventId = 'dry'): State => {
    const round = room(near, floor, event);
    return Object.assign(round, { rules: { ...rulesOf({ event }), ...rules } });
  };

  it('come from the event, then the twist, then the setup', () => {
    expect(rulesOf({ event: 'fuse' })).toMatchObject({ loadout: ['hammer'], carrierOnly: false, hook: true });
    expect(rulesOf({ event: 'dry', twist: 'hammers' })).toMatchObject({ loadout: ['hammer'], endless: true, spareJump: true });
    expect(rulesOf({ event: 'dry', twist: 'hammers', rules: { loadout: ['boomerang'] } }).loadout).toEqual(['boomerang']);
    expect(createRound({ ...setup('dry', 'raft'), rules: { loadout: ['laser'] } }).players.every(({ weapon }) => weapon === 'laser')).toBe(true);
  });

  it('change physics too, but only what they name and never the size of a body', () => {
    expect(physicsOf({ event: 'fuse' })).toBe(PARTY);
    expect(physicsOf({ event: 'dry' })).toEqual({ ...PARTY, hits: { ...PARTY.hits, grenade: { ...PARTY.hits.grenade, ...DRY_GRENADE }, hammer: DRY_HAMMER } });
    const { physics, rules } = createRound({ ...setup('fuse', 'ratrace'), rules: { physics: { move: { gravity: 500 }, grenade: { reload: 90 } } } });
    expect(physics).toEqual({ ...PARTY, move: { ...PARTY.move, gravity: 500 }, grenade: { ...PARTY.grenade, reload: 90 } });
    expect(rules).toEqual(rulesOf({ event: 'fuse' }));
    // @ts-expect-error Maps are built around it.
    expect(() => physicsOf({ event: 'dry', rules: { physics: { move: { bodyHalfSize: { x: 20, y: 20 } } } } })).toThrow();
    // @ts-expect-error A typing mistake.
    expect(() => physicsOf({ event: 'dry', rules: { physics: { move: { gravty: 1 } } } })).toThrow();
  });

  it.each([60, 75])('skips the fade cue when a spell lasts only %i ticks', lasts => {
    const spells = { change: LOW_GRAVITY, first: [1, 0], gap: [100, 0], lasts } as const;
    const round = room([vec(500, 605), vec(900, 605)], floor, 'playground');
    Object.assign(round, { rules: rulesOf({ event: 'playground', rules: { spells } }) });
    const phases = only(run(round, 121 + lasts), 'spell').map(event => event.phase);
    expect(phases).toEqual(['warning', 'start']);
    expect(round.spell).toBeUndefined();
  });

  it('make everything lighter with the moon twist: a warning, a while, a last call, and as before', () => {
    const round = room([{ x: 500, y: 605 }, { x: 900, y: 605 }], floor, 'playground');
    Object.assign(round, { rules: rulesOf({ event: 'playground', twist: 'moon' }) });
    /** How far one falls and a grenade drops in ten ticks. */
    const drop = () => {
      const copy = structuredClone(round);
      copy.players[0].position = vec(500, 200);
      copy.players[0].velocity = vec();
      run(copy, 1, [shoot]);
      const from = copy.shots[0].position.y;
      run(copy, 9);
      return [copy.players[0].position.y - 200, copy.shots[0].position.y - from];
    };
    const usual = drop();
    const phases: [string, number][] = [];
    while (phases.length < 3 && round.tick < round.startsAt + 900) phases.push(...only(run(round, 1), 'spell').map(({ phase }): [string, number] => [phase, round.tick]));
    expect(phases.map(([phase]) => phase)).toEqual(['warning', 'start', 'fading']);
    expect(phases[1][1] - phases[0][1]).toBeGreaterThanOrEqual(90);
    drop().forEach((far, i) => expect(far / usual[i]).toBeCloseTo(0.4, 1));
    run(round, round.spell!.until - round.tick);
    expect(round.spell).toBeUndefined();
    expect(drop()).toEqual(usual);
  });

  it.each(EVENT_IDS)('let %s shoot at the pace its physics say', event => {
    const round = createRound({ ...setup(event, 'raft'), rules: { loadout: ['grenade'], endless: true, carrierOnly: false, crates: false, physics: { grenade: { reload: 50, speed: 700 } } } }) as State;
    round.tick = round.startsAt;
    const [first] = only(run(round, 1, [shoot]), 'fire');
    expect(Math.round(Math.hypot(round.shots[0].velocity.x, round.shots[0].velocity.y) / 10)).toBe(70);
    expect(first.seat).toBe(0);
    expect(round.players[0]).toMatchObject({ cooldown: 50, reload: 50 });
  });

  it('turn hooking rivals off in any mode', () => {
    const grabs = (hook: boolean) => only(run(turned({ hook }), 20, [{ ...idle, hook: true }]), 'grab').length;
    expect(grabs(true)).toBe(1);
    expect(grabs(false)).toBe(0);
  });

  it('spare partners from every weapon', () => {
    for (const weapon of Object.keys(WEAPONS) as WeaponId[]) {
      const hits = (teams: boolean) => {
        const round = turned({ teams });
        round.players[0].weapon = weapon;
        // A boomerang only flies once the button comes up again.
        return only([...run(round, 30, [shoot]), ...run(round, 10)], 'hit').filter(({ seat }) => seat === 1).length;
      };
      expect(hits(false), weapon).toBeGreaterThan(0);
      expect(hits(true), weapon).toBe(0);
    }
  });

  it('leave a crate weapon in hand for a while where the usual one is endless', () => {
    const round = turned({ loadout: ['hammer'], endless: true });
    deal(round);
    round.players[0].position = vec(200, 605);
    round.crates = [{ id: 99, weapon: 'boomerang', position: vec(200, 605), falling: false }];
    expect(only(run(round, 1), 'pickup')).toHaveLength(1);
    run(round, CRATE.lasts - 10);
    expect(round.players[0].weapon).toBe('boomerang');
    run(round, 20);
    expect(round.players[0]).toMatchObject({ weapon: 'hammer', ammo: Infinity });
  });

  it.each([false, true])('deals one freeze grenade kit without changing other grenades, endless %s', endless => {
    const usualCrates = rulesOf({ event: 'dry' }).crates!;
    const crates = { ...usualCrates, pool: [{ weapon: 'grenade', mod: 'freeze' }], from: 590 } as const;
    const round = turned({ endless, crates });
    round.players[0].position = vec(300, 605);
    round.players[1].position = vec(900, 605);
    round.crateSpots = [300];
    round.nextCrate = 0;
    expect(only(run(round, 1), 'pickup')).toEqual([{ type: 'pickup', seat: 0, weapon: 'grenade', mod: 'freeze' }]);
    const pickupAt = round.tick;
    // A second pickup at the same spot would refresh the timer.
    round.crateSpots = [];
    const up = { ...shoot, aim: vec(0, -1) };
    expect(only(run(round, 1, [up, up]), 'fire').map(({ mod }) => mod)).toEqual(['freeze', undefined]);
    expect(round.shots.map(({ mod }) => mod)).toEqual(['freeze', undefined]);
    run(round, pickupAt + CRATE.lasts - round.tick - 1);
    expect(round.players[0].mod).toBe('freeze');
    run(round, 1);
    expect(round.players[0]).toMatchObject({ weapon: 'grenade', mod: undefined, ammo: Infinity });
  });

  it('let a hammer send back the grenades of rivals, not of a partner', () => {
    for (const teams of [true, false]) {
      const round = turned({ teams });
      round.players[0].weapon = 'hammer';
      addShot(round, 'grenade', 1, vec(560, 560), vec(0, 0));
      run(round, 1, [shoot]);
      expect(round.shots[0].owner).toBe(teams ? 1 : 0);
    }
  });

  it('let a blast send back the grenades of rivals, not of a partner', () => {
    for (const teams of [true, false]) {
      const round = turned({ teams });
      addShot(round, 'grenade', 1, vec(560, 560), vec(0, 0));
      explode(round, vec(540, 560), 0, 'grenade');
      expect(round.shots[0].owner).toBe(teams ? 1 : 0);
    }
  });

  it('merges freezing and crates field by field, and replaces a loadout as a whole', () => {
    const cold = { loadout: [{ weapon: 'hammer', mod: 'freeze' }], freeze: { keeps: ['hook'] } } as const;
    expect(over(cold, { freeze: { ticks: 60 } })).toEqual({ ...cold, freeze: { keeps: ['hook'], ticks: 60 } });
    expect(rulesOf({ event: 'dry', rules: over(cold, { loadout: ['grenade'] }) }).loadout).toEqual(['grenade']);
    const usual = rulesOf({ event: 'volley' }).crates!;
    expect(rulesOf({ event: 'volley', rules: over({ crates: { shots: 6 } }, { crates: { most: 3 } }) }).crates).toEqual({ ...usual, shots: 6, most: 3 });
  });

  it('turn crates off with `false`, and back on from the usual ones', () => {
    const usual = rulesOf({ event: 'dry' }).crates!;
    expect(rulesOf({ event: 'dry', rules: { crates: false } }).crates).toBeUndefined();
    expect(rulesOf({ event: 'dry', rules: over({ crates: false }, { knock: 2 }) }).crates).toBeUndefined();
    // A card that changes one number leaves what its mode changed alone.
    expect(over({ physics: { hits: { grenade: { base: 1, gain: 2 } }, move: { gravity: 3 } } }, { physics: { hits: { grenade: { gain: 4 } }, blast: { bite: 5 } } }).physics)
      .toEqual({ hits: { grenade: { base: 1, gain: 4 } }, move: { gravity: 3 }, blast: { bite: 5 } });
    expect(rulesOf({ event: 'dry', rules: over({ crates: false }, { crates: { most: 3 } }) }).crates).toEqual({ ...usual, most: 3 });
    expect(rulesOf({ event: 'dry', twist: 'hammers', rules: { crates: { most: 3 } } }).crates).toEqual({ ...usual, most: 3 });
  });

  it('keep everyone on their half without a net', () => {
    const round = turned({ halves: true });
    round.players[0].position = vec(955, 605);
    run(round, 30, [{ ...idle, move: 1 }]);
    expect(round.players[0].position.x).toBeLessThan(960);
  });

  it('give the spare jump back only where it is on', () => {
    for (const spareJump of [true, false]) {
      const round = turned({ spareJump });
      round.players[1].airJumpsUsed = 1;
      hit(round, round.players[1], 0, 'grenade', vec(1, 0), 1);
      expect(round.players[1].airJumpsUsed).toBe(spareJump ? 0 : 1);
    }
  });
});

describe('mix checks', () => {
  it.each(EVENT_IDS)('accepts the default switches for %s', event => {
    expect(problemWith(event, {})).toBeUndefined();
  });

  it('requires an event that knows what to do with its hits or carrier', () => {
    expect(problemWith('paint', { strike: 'catch' })).toMatch(/only zCatch/);
    expect(problemWith('catch', { strike: 'out' })).toMatch(/needs hits that catch/);
    expect(problemWith('catch', { hurt: false })).toMatch(/needs hits that catch/);
    expect(problemWith('dry', { carrierOnly: true })).toMatch(/only Bomb Tag/);
    expect(problemWith('fuse', { hurt: false })).toMatch(/needs hits to pass/);
  });

  it('checks every kit in both pools, and their weights', () => {
    expect(problemWith('dry', { loadout: ['hammer', { weapon: 'grenade', mod: 'strong' }] })).toMatch(/strong does not fit grenade/);
    expect(problemWith('dry', { crates: { pool: [{ weapon: 'hammer', mod: 'triple' }] } })).toMatch(/triple does not fit hammer/);
    expect(problemWith('dry', { crates: { pool: ['hammer', { weapon: 'laser', mod: 'bomb', weight: 0.1 }] } })).toMatch(/bomb does not fit laser/);
    expect(problemWith('dry', over(LEGACY_TWISTS.hammers, { loadout: [{ weapon: 'hammer', mod: 'freeze' }] }))).toBeUndefined();
    expect(problemWith('volley', { loadout: ['hammer', { weapon: 'hammer', mod: 'freeze' }], deal: 'each' })).toMatch(/hurt off/);
    expect(problemWith('dry', { loadout: [] })).toMatch(/loadout needs at least one weapon/);
    expect(problemWith('dry', { crates: { pool: [] } })).toMatch(/crates.pool needs at least one weapon/);
    for (const weight of [0, -1, NaN, Infinity]) expect(problemWith('dry', { loadout: ['hammer', { weapon: 'laser', weight }] })).toMatch(/a weight is a number above 0/);
  });

  it.each([
    { event: 'catch', rules: {} },
    { event: 'dry', rules: { strike: 'out' } },
  ] as const)('allows only weak hits to freeze when solid hits decide the fight in $event', ({ event, rules }) => {
    for (const weapon of ['hammer', 'laser', 'boomerang'] as const) {
      expect(problemWith(event, { ...rules, loadout: [{ weapon, mod: 'freeze' }] })).toMatch(`${weapon} hits are always solid`);
    }
    expect(problemWith(event, { ...rules, loadout: [{ weapon: 'grenade', mod: 'freeze' }] })).toBeUndefined();
  });

  it('checks freezing only for crates a mix makes available', () => {
    const crates = rulesOf({ event: 'dry' }).crates!;
    const strike = 'out';
    expect(problemWith('dry', { strike })).toBeUndefined();
    expect(problemWith('dry', { strike, crates })).toMatch(/laser hits are always solid/);
    expect(problemWith('dry', { strike, crates: { ...crates, most: 0 } })).toBeUndefined();
    expect(problemWith('dry', { strike, crates: { most: 3 } })).toMatch(/laser hits are always solid/);
    expect(problemWith('dry', { strike, crates: { pool: ['hammer'] } })).toBeUndefined();
  });
});

it.each(ARENAS.map(({ id }) => id))('no crate lands on the roof of %s, whatever mode is played there', id => {
  const crates = rulesOf({ event: 'fuse' }).crates!;
  for (const layout of layoutsOf(id)) {
    const round = layout as State;
    Object.assign(round, { rules: { ...round.rules, crates: { ...crates, most: Infinity } }, crates: [], events: [] });
    for (const x of round.crateSpots) {
      round.nextCrate = round.tick;
      stepCrates(round, [x]);
    }
    round.nextCrate = Infinity;
    for (let tick = 0; tick < 360; tick++) stepCrates(round, []);
    for (const { action, position } of only(round.events, 'crate')) if (action === 'land') expect(position.y, `at ${position.x}`).toBeGreaterThan(TILE);
  }
});
