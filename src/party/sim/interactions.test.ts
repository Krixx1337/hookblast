import { distance, normalizeOrZero, sub, vec, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { step } from '.';
import { block, type Place } from './arenas/arena';
import { idle, room } from './fixtures';
import { bare } from './paint';
import { rulesOf, type Rules } from './rules';
import { addShot, type State } from './state';
import { TILE } from './tuning';
import { WIDTH, type EventId, type RoundEvent, type WeaponId } from './types';
import { arm, WEAPONS } from './weapons';

/**
 * What every weapon does to everything it can meet: `true` for something, `false` for nothing, on purpose.
 * `'gap'` is nothing so far, though it should: see docs/todo/architecture-plan.md. Once it works, this test says so.
 */
type Does = Record<keyof typeof TRIALS, boolean | 'gap'>;
const DOES: Record<WeaponId, Does> = {
  grenade: { rival: true, beachBall: true, football: true, tile: true, weight: true, shot: true, freezes: true, paints: true, passesBomb: 'gap', catches: 'gap', takesOut: 'gap' },
  hammer: { rival: true, beachBall: true, football: true, tile: false, weight: false, shot: true, freezes: true, paints: true, passesBomb: true, catches: 'gap', takesOut: 'gap' },
  boomerang: { rival: true, beachBall: 'gap', football: 'gap', tile: true, weight: false, shot: false, freezes: true, paints: true, passesBomb: 'gap', catches: 'gap', takesOut: true },
  laser: { rival: true, beachBall: 'gap', football: 'gap', tile: false, weight: false, shot: false, freezes: true, paints: true, passesBomb: 'gap', catches: true, takesOut: 'gap' },
};

interface Trial {
  event: EventId;
  rules?: Partial<Rules>;
  /** Hits with this weapon freeze. Nothing does in the other trials. */
  freezing?: boolean;
  /** Where the thing is. Without it, whoever stands at `RIVAL`. */
  at?: Vec2;
  places?: readonly Place[];
  start?(round: State): void;
  /** Before every step, so that nothing moves away by itself. */
  keep?(round: State): void;
  /** Whether it did something, after a step. */
  worked(round: State, events: readonly RoundEvent[]): boolean;
}

/** In line with the tiles, or nothing sticks to it. */
const GROUND = block('solid', 0, 640, WIDTH, 64);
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
  freezes: { event: 'playground', freezing: true, worked: (_, events) => events.some(event => event.type === 'freeze' && event.seat === 1) },
  paints: {
    event: 'paint', start: round => { round.paint = bare(round); },
    worked: (_, events) => events.some(event => event.type === 'paint' && event.seat === 0 && event.how !== 'touch'),
  },
  passesBomb: {
    event: 'fuse', start: round => { round.bomb = { holder: 0, fuse: 900, fuseMax: 900, cooldown: 0 }; },
    worked: (_, events) => events.some(event => event.type === 'tag' && event.by === 0),
  },
  catches: { event: 'catch', worked: (_, events) => events.some(event => event.type === 'caught' && event.by === 0) },
  takesOut: { event: 'dry', rules: { oneHit: true }, worked: round => round.players[1].out !== undefined },
} satisfies Record<string, Trial>;

/** Shoot for long enough to throw what has to be wound up, let go, and see. Everyone stays where they are. */
function tryOut(weapon: WeaponId, { event, rules, freezing, at = RIVAL, places = [], start, keep, worked }: Trial): boolean {
  const spots = [SHOOTER, at === RIVAL ? RIVAL : vec(1500, 626), vec(1600, 626), vec(1700, 626)];
  const round = room(spots, [GROUND, ...places], event);
  Object.assign(round, { rules: { ...rulesOf({ event }), weapon, endless: true, crates: undefined, freeze: { ...rulesOf({ event }).freeze, by: freezing ? [weapon] : [] }, ...rules } });
  for (const player of round.players) arm(round, player);
  start?.(round);
  const aim = normalizeOrZero(sub(at, SHOOTER));
  for (let tick = 0; tick < 70; tick++) {
    for (const player of round.players) if (!player.out) Object.assign(player, { position: { ...spots[player.seat] }, velocity: vec() });
    keep?.(round);
    step(round, [{ ...idle, aim, fire: tick < 25 }]);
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
