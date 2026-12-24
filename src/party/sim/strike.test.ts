import { vec, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { step } from '.';
import { block } from './arenas/arena';
import { blastFalloff, bowl, explode } from './combat';
import { popBalloon } from './ducks';
import { idle, only, room, shoot } from './fixtures';
import { rulesOf, type Rules } from './rules';
import { addShot, type State } from './state';
import { BLAST, SOLID } from './tuning';
import { WIDTH, type EventId, type RoundEvent, type WeaponId } from './types';
import { deal, WEAPONS } from './weapons';

/** What a hit on a rival does goes by `Rules.strike`, whatever the weapon. */

const GROUND = block('solid', 0, 640, WIDTH, 64);
const SPOTS = [vec(500, 626), vec(590, 626), vec(1500, 626), vec(1700, 626)];
const ALL = Object.keys(WEAPONS) as WeaponId[];
/** As far from a blast as makes this share of a full hit. */
const awayFor = (share: number) => BLAST.radius - share * (BLAST.radius - BLAST.core);

function duel(event: EventId, rules: Partial<Rules>, spots: readonly Vec2[] = SPOTS, places = [GROUND]): State {
  const round = room(spots, places, event);
  Object.assign(round, { rules: { ...rulesOf({ event }), endless: true, crates: undefined, ...rules } });
  deal(round);
  return round;
}

/** Seat 0 attacks seat 1 for long enough to throw what has to be wound up. Nobody moves. */
function attack(round: State, ticks = 70): RoundEvent[] {
  const spots = round.players.map(({ position }) => ({ ...position }));
  const events: RoundEvent[] = [];
  for (let tick = 0; tick < ticks; tick++) {
    for (const player of round.players) if (!player.out && !player.caught) Object.assign(player, { position: { ...spots[player.seat] }, velocity: vec() });
    step(round, [tick < 25 ? shoot : idle]);
    events.push(...round.events);
  }
  return events;
}

describe.each(ALL)('a %s', weapon => {
  // An orb never does anything but trade places, see `swap.test.ts`.
  const strikes = weapon !== 'swap';

  it.runIf(strikes)('takes out for whoever used it', () => {
    const round = duel('dry', { loadout: [weapon], strike: 'out' });
    expect(only(attack(round), 'splash')).toEqual([expect.objectContaining({ seat: 1, by: 0, how: weapon === 'boomerang' ? 'cut' : 'burst' })]);
  });

  it.runIf(strikes)('spares partners, whoever cannot be hurt, and whoever just came back', () => {
    for (const strike of ['catch', 'out'] as const) {
      const got = (rules: Partial<Rules>, start: Partial<State['players'][number]> = {}) => {
        const round = duel('catch', { loadout: [weapon], strike, ...rules });
        Object.assign(round.players[1], start);
        return attack(round).filter(event => (event.type === 'caught' || event.type === 'splash') && event.seat === 1).length;
      };
      expect(got({}), strike).toBeGreaterThan(0);
      expect(got({ teams: true }), strike).toBe(0);
      expect(got({ hurt: false }), strike).toBe(0);
      expect(got({}, strike === 'catch' ? { safeUntil: Infinity } : { immuneUntil: Infinity }), strike).toBe(0);
    }
  });

  it('ends the safe time of whoever attacks with it', () => {
    const round = duel('catch', { loadout: [weapon] });
    round.players[0].safeUntil = Infinity;
    attack(round);
    expect(round.players[0].safeUntil).toBeUndefined();
  });
});

describe('a mutual catch in the same tick is up to luck', () => {
  const luckOf = (start: (seed: number) => State) => {
    const luck = [0, 0];
    for (let seed = 0; seed < 30; seed++) {
      const round = start(seed);
      const caught = round.players.filter(player => player.caught);
      expect(caught).toHaveLength(1);
      luck[caught[0].seat]++;
    }
    return Math.min(...luck);
  };

  it('between hammers', () => {
    expect(luckOf(seed => {
      const round = duel('catch', { loadout: ['hammer'] });
      round.random = seed * 7919;
      step(round, [shoot, { ...shoot, aim: vec(-1, 0) }]);
      return round;
    })).toBeGreaterThan(5);
  });

  it('between grenades', () => {
    expect(luckOf(seed => {
      const round = duel('catch', { loadout: ['grenade'] }, [vec(500, 626), vec(900, 626), vec(1500, 626)]);
      round.random = seed * 7919;
      addShot(round, 'grenade', 0, vec(880, 626), vec(1000, 0));
      addShot(round, 'grenade', 1, vec(520, 626), vec(-1000, 0));
      step(round, []);
      return round;
    })).toBeGreaterThan(5);
  });
});

describe('a blast', () => {
  const blastAt = (strike: Rules['strike'], share: number, places = [GROUND]) => {
    const round = duel('catch', { loadout: ['grenade'], strike }, SPOTS, places);
    const { x, y } = SPOTS[1];
    explode(round, vec(x + awayFor(share), y), 0, 'grenade');
    return { hits: only(round.events, 'hit').filter(({ seat }) => seat === 1).length, struck: round.strikes.length + (round.players[1].taken ? 1 : 0) };
  };

  it.each(['catch', 'out'] as const)('needs to be solid to %s, and throws below that', strike => {
    expect(blastFalloff(awayFor(SOLID), BLAST)).toBeCloseTo(SOLID);
    expect(blastAt(strike, SOLID + 0.05)).toEqual({ hits: 0, struck: 1 });
    expect(blastAt(strike, SOLID - 0.05)).toEqual({ hits: 1, struck: 0 });
  });

  it.each(['catch', 'out'] as const)('against the floor or a wall can %s whoever is next to it', strike => {
    const wall = block('solid', SPOTS[1].x + 40, 500, 32, 140);
    for (const [from, way] of [[vec(SPOTS[1].x - 30, 560), vec(0, 1000)], [vec(SPOTS[1].x + 10, 590), vec(1000, 0)]]) {
      const round = duel('catch', { loadout: ['grenade'], strike }, SPOTS, [GROUND, wall]);
      addShot(round, 'grenade', 0, from, way);
      const events = attack(round, 12).filter(({ type }) => type === 'caught' || type === 'splash');
      expect(events).toMatchObject([{ seat: 1, by: 0 }]);
    }
  });

  it('only throws through a wall', () => {
    const wall = block('solid', SPOTS[1].x + 24, 560, 8, 80);
    expect(blastAt('catch', SOLID + 0.05, [GROUND, wall])).toEqual({ hits: 1, struck: 0 });
  });
});

it('balloons and thrown bodies only throw', () => {
  for (const strike of ['catch', 'out'] as const) {
    const round = duel('catch', { strike, bowl: true }, [vec(500, 626), vec(530, 626), vec(1500, 626)]);
    popBalloon(round, { id: 9, kind: 'balloon', owner: 2, position: vec(530, 626), velocity: vec(), age: 0 });
    Object.assign(round.players[0], { tumble: 20, velocity: vec(1500, 0), influences: [{ by: 2, how: 'blast', strength: 900, tick: round.tick }] });
    bowl(round, [vec(1500, 0), vec(), vec()]);
    expect(only(round.events, 'hit').map(({ weapon }) => weapon)).toEqual(expect.arrayContaining(['balloon', 'body']));
    expect(round.strikes).toEqual([]);
    expect(round.players.some(({ taken }) => taken)).toBe(false);
  }
});

it('a bomb goes to whoever the blast hits hardest, not to the lower seat', () => {
  const round = duel('fuse', { loadout: ['grenade'] }, [vec(200, 626), vec(560, 626), vec(700, 626)]);
  round.bomb = { holder: 0, fuse: 900, fuseMax: 900, cooldown: 0 };
  addShot(round, 'grenade', 0, vec(672, 600), vec(0, 1000));
  const events = attack(round, 6);
  expect(only(events, 'hit').map(({ seat }) => seat)).toEqual(expect.arrayContaining([1, 2]));
  expect(only(events, 'tag')).toMatchObject([{ seat: 2, by: 0 }]);
});

it('a bomb is not passed on by what its holder threw before they had it', () => {
  const round = duel('fuse', { loadout: ['hammer'] });
  round.bomb = { holder: 0, fuse: 900, fuseMax: 900, cooldown: 0 };
  addShot(round, 'grenade', 0, vec(570, 626), vec(1000, 0));
  step(round, []);
  expect(only(round.events, 'hit').some(({ seat, by }) => seat === 1 && by === 0)).toBe(true);
  expect(round.bomb.holder).toBe(0);
});
