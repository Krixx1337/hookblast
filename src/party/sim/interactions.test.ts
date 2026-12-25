import { distance, normalizeOrZero, sub, vec, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { step } from '.';
import { block, type Place } from './arenas/arena';
import { idle, ROOM, room } from './fixtures';
import { MODS } from './mods';
import { bare } from './paint';
import { PARTY } from './physics';
import { rulesOf, type Rules } from './rules';
import { addShot, type State } from './state';
import { BOOMERANG, POWERS, SLASH, TILE } from './tuning';
import type { EventId, ModId, RoundEvent, WeaponId } from './types';
import { deal, WEAPONS } from './weapons';

/**
 * What every weapon does to everything it can meet: `true` for something, `false` for nothing, on purpose.
 * `'gap'` is nothing so far, though it should. Once it works, this test says so.
 */
type Does = Record<keyof typeof TRIALS, boolean | 'gap'>;
const DOES: Record<WeaponId, Does> = {
  grenade: { rival: true, beachBall: true, football: true, tile: true, weight: true, shot: true, freezes: false, paints: true, passesBomb: true, catches: true, takesOut: true },
  hammer: { rival: true, beachBall: true, football: true, tile: false, weight: false, shot: true, freezes: false, paints: true, passesBomb: true, catches: true, takesOut: true },
  boomerang: { rival: true, beachBall: true, football: true, tile: true, weight: false, shot: false, freezes: false, paints: true, passesBomb: true, catches: true, takesOut: true },
  laser: { rival: true, beachBall: true, football: true, tile: false, weight: false, shot: false, freezes: false, paints: true, passesBomb: true, catches: true, takesOut: true },
  spear: { rival: true, beachBall: true, football: true, tile: true, weight: false, shot: false, freezes: false, paints: true, passesBomb: true, catches: true, takesOut: true },
};

interface Trial {
  event: EventId;
  rules?: Partial<Rules>;
  rival?: Vec2;
  /** Where to aim. Without it, aim at the rival. */
  at?: Vec2;
  hold?: number;
  places?: readonly Place[];
  start?(round: State): void;
  /** Before every step, so that nothing moves away by itself. */
  keep?(round: State): void;
  /** Whether it did something, after a step. */
  worked(round: State, events: readonly RoundEvent[]): boolean;
}

/** In line with the tiles, or nothing sticks to it. */
const GROUND = block('solid', 0, 640, ROOM.width, 64);
const SHOOTER = vec(500, 626);
/** In reach of a hammer, and too far for bodies to touch. */
const RIVAL = vec(590, 626);
const UP = vec(590, 560);
const holdBall = (round: State) => Object.assign(round.ball!, { position: { ...UP }, velocity: vec(), servedAt: 0 });
const ballTouched = (_: State, events: readonly RoundEvent[]) => events.some(event => event.type === 'touch' && event.seat === 0);

const TRIALS = {
  rival: { event: 'playground', worked: (_, events) => events.some(event => event.type === 'hit' && event.seat === 1 && event.by === 0) },
  beachBall: { event: 'volley', at: UP, keep: holdBall, worked: ballTouched },
  football: { event: 'football', at: UP, keep: holdBall, worked: ballTouched },
  tile: { event: 'playground', at: vec(592, 592), places: [block('brittle', 576, 576, TILE)], worked: (_, events) => events.some(({ type }) => type === 'break') },
  weight: {
    event: 'playground', at: UP, places: [{ ...block('weight', UP.x - 32, UP.y - 32, 64), pivot: vec(UP.x, UP.y - 400) }],
    start: round => { round.pendulums = [{ block: round.blocks[1].id, length: 400, angle: 0, spin: 0, swing: 0 }]; },
    worked: round => round.pendulums[0].pushedBy?.by === 0,
  },
  shot: {
    // Grenades only go off against something, so there is a wall behind it.
    event: 'playground', at: UP, places: [block('solid', 640, 480, TILE, 100)],
    keep: round => {
      if (!round.shots.some(({ owner }) => owner === 1)) addShot(round, 'grenade', 1, UP, vec());
      Object.assign(round.shots.find(({ owner }) => owner === 1)!, { position: { ...UP }, velocity: vec(), age: 0 });
    },
    worked: ({ shots }) => shots.every(({ owner }) => owner !== 1) && shots.some(({ kind, position }) => kind === 'grenade' && distance(position, UP) < 60),
  },
  freezes: { event: 'playground', worked: (_, events) => events.some(event => event.type === 'freeze' && event.seat === 1 && event.by === 0) },
  paints: {
    event: 'paint', start: round => { round.paint = bare(round); },
    worked: (_, events) => events.some(event => event.type === 'paint' && event.seat === 0 && event.how !== 'touch'),
  },
  passesBomb: {
    event: 'fuse', start: round => { round.bomb = { holder: 0, fuse: 900, fuseMax: 900, cooldown: 0 }; },
    worked: (_, events) => events.some(event => event.type === 'tag' && event.by === 0),
  },
  catches: { event: 'catch', worked: (_, events) => events.some(event => event.type === 'caught' && event.by === 0) },
  takesOut: { event: 'dry', rules: { strike: 'out' }, worked: round => round.players[1].out !== undefined },
} satisfies Record<string, Trial>;

/** Shoot for long enough to throw what has to be wound up, let go, and see. Everyone stays where they are. */
function tryOut(weapon: WeaponId, { event, rules, rival, at = rival ?? RIVAL, hold = 25, places = [], start, keep, worked }: Trial, mod?: ModId): boolean {
  const spots = [SHOOTER, rival ?? (at === RIVAL ? RIVAL : vec(1500, 626)), vec(1600, 626), vec(1700, 626)];
  const round = room(spots, [GROUND, ...places], event);
  Object.assign(round, { rules: { ...rulesOf({ event }), loadout: [{ weapon, mod }], endless: true, crates: undefined, ...rules } });
  deal(round);
  start?.(round);
  const aim = normalizeOrZero(sub(at, SHOOTER));
  for (let tick = 0; tick < 70; tick++) {
    for (const player of round.players) if (!player.out) Object.assign(player, { position: { ...spots[player.seat] }, velocity: vec() });
    keep?.(round);
    step(round, [{ ...idle, aim, fire: tick < hold }]);
    if (worked(round, round.events)) return true;
  }
  return false;
}

describe.each(Object.keys(WEAPONS) as WeaponId[])('the %s', weapon => {
  it.each(Object.keys(TRIALS) as (keyof typeof TRIALS)[])('%s', trial => {
    const does = DOES[weapon][trial];
    expect(tryOut(weapon, TRIALS[trial]), does === 'gap' ? 'closes a gap: make it true in DOES' : undefined).toBe(does === true);
  });
});

const MOD_TRIALS: Record<ModId, (weapon: WeaponId) => Trial> = {
  freeze: () => TRIALS.freezes,
  strong: weapon => ({
    ...TRIALS.rival,
    worked: (_, events) => events.some(event => event.type === 'hit' && event.seat === 1 && event.power > PARTY.hits[weapon].base),
  }),
  big: weapon => weapon === 'hammer'
    ? { ...TRIALS.rival, rival: vec(670, 626) }
    : weapon === 'grenade'
      ? { ...TRIALS.rival, worked: (_, events) => events.some(event => event.type === 'blast' && event.owner === 0 && event.radius > PARTY.blast.radius) }
      : weapon === 'spear'
        ? {
          ...TRIALS.tile,
          at: vec(592, 630),
          places: [block('brittle', 576, 608, TILE), block('brittle', 576, 576, TILE), block('solid', 608, 576, TILE)],
          worked: (_, events) => events.some(event => event.type === 'break' && event.blocks.length > 1),
        }
        : { ...TRIALS.rival, rival: RIVAL, at: vec(590, 555) },
  quick: weapon => ({
    ...TRIALS.rival,
    worked: ({ players }) => players[0].reload > 0 && players[0].reload < (weapon === 'boomerang' ? BOOMERANG.reload : PARTY[weapon].reload),
  }),
  triple: weapon => ({
    ...TRIALS.rival,
    worked: ({ shots }, events) => weapon === 'laser'
      ? events.filter(event => event.type === 'beam' && event.seat === 0).length === 3
      : shots.filter(({ owner }) => owner === 0).length === 3,
  }),
  bomb: () => ({ ...TRIALS.rival, worked: (_, events) => events.some(event => event.type === 'blast' && event.owner === 0 && event.radius === POWERS.blast) }),
  kick: () => ({
    event: 'playground',
    at: vec(1500, 626),
    worked: ({ players }, events) => events.some(event => event.type === 'fire' && event.seat === 0) && players[0].velocity.x < -100,
  }),
  bounce: weapon => weapon === 'laser'
    ? {
      event: 'playground',
      at: vec(640, 626),
      places: [block('solid', 640, 480, TILE, 160), block('solid', 400, 480, TILE, 160)],
      worked: (_, events) => events.some(event => event.type === 'beam' && event.seat === 0 && event.points.length > 3),
    }
    : weapon === 'boomerang'
      ? {
        event: 'playground',
        at: vec(600, 560),
        places: [block('solid', 600, 400, TILE, 240), block('solid', 400, 400, TILE, 240), block('solid', 400, 368, 232, TILE)],
        worked: ({ shots }) => shots.some(shot => shot.kind === 'boomerang' && !shot.resting && (shot.bounces ?? 0) >= 3),
      }
      : {
        event: 'playground',
        at: vec(640, 610),
        places: [block('solid', 640, 480, TILE, 160)],
        worked: (_, events) => events.some(event => event.type === 'bounce'),
      },
  pull: () => ({
    ...TRIALS.rival,
    worked: ({ players }, events) => events.some(event => event.type === 'hit' && event.seat === 1 && event.by === 0) && players[1].velocity.x < 0,
  }),
};

describe.each(Object.keys(MODS) as ModId[])('the %s modifier', mod => {
  it.each(MODS[mod].weapons)('changes the %s', weapon => {
    const trial = MOD_TRIALS[mod](weapon);
    expect(tryOut(weapon, trial)).toBe(false);
    expect(tryOut(weapon, trial, mod)).toBe(true);
  });
});

it('freezes with the boomerang slash too', () => {
  expect(tryOut('boomerang', { ...TRIALS.freezes, hold: SLASH.tap, rival: vec(570, 626) }, 'freeze')).toBe(true);
});
