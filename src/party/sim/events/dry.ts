import { clamp } from '@hookblast/physics';
import { arenaOf } from '../arenas';
import { creditFor, forgetInfluences } from '../combat';
import { detach } from '../hooks';
import { floorBelow } from '../queries';
import { alive, emit, type Body, type State } from '../state';
import { free, terrainOf } from '../terrain';
import { BODY_RADIUS, COUNTDOWN_TICKS, CRATE, DT, OFFSTAGE, TICK_RATE } from '../tuning';
import { WIDTH } from '../types';
import type { GameEvent } from '.';

const TIDE_WARNING = 3 * TICK_RATE;
/** The water starts slowly and speeds up, so even the top anchors go under within about 20 seconds. */
const TIDE = { speed: 12, acceleration: 2.6 };

export const dry: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  start(round) {
    const { twist, standings } = round.setup;
    if (twist === 'hammers') {
      round.crateSpots = [];
      for (const player of round.players) {
        player.weapon = 'hammer';
        player.ammo = Infinity;
      }
    } else if (twist === 'crates') {
      round.nextCrate = round.startsAt + 45;
    } else if (twist === 'bounty') {
      let best = 0;
      let bestScore = standings?.[0] ?? 0;
      for (let seat = 1; seat < round.players.length; seat += 1) {
        const score = standings?.[seat] ?? 0;
        if (score > bestScore) {
          best = seat;
          bestScore = score;
        }
      }
      round.crown = best;
    }
    if (twist !== 'crates') round.nextCrate = Math.max(round.nextCrate, round.startsAt + CRATE.calm);
  },
  judge(round) {
    if (round.setup.twist === 'hammers') {
      for (const player of alive(round)) {
        player.weapon = 'hammer';
        player.ammo = Infinity;
      }
    } else if (round.setup.twist === 'crates' && round.nextCrate > round.tick + 130) {
      round.nextCrate = round.tick + 130;
    }
    rise(round);
    forgetInfluences(round);
    const fallen = alive(round).filter(player => isOut(round, player));
    const place = alive(round).length - fallen.length + 1;
    // Credit everyone first: two going down together may be holding each other.
    const credits = fallen.map(player => creditFor(round, player));
    fallen.forEach((player, i) => {
      const { x, y } = player.position;
      const position = { x: clamp(x, -OFFSTAGE, WIDTH + OFFSTAGE), y: Math.min(y, round.water!) };
      emit(round, {
        type: 'splash', seat: player.seat, by: credits[i]?.by, how: credits[i]?.how ?? (tideTook(round, player) ? 'tide' : 'slip'), position,
      });
      eliminate(round, player, place);
    });
    for (const player of alive(round)) watchForSave(round, player);

    const left = alive(round);
    if (left.length > 1) return;
    round.over = true;
    round.winners = (left.length ? left : fallen).map(({ seat }) => seat);
    emit(round, { type: 'over' });
  },
  epilogue(round) {
    rise(round);
    for (const winner of alive(round)) float(round, winner);
  },
};

export function tideStart(round: State): number {
  return round.startsAt + (arenaOf(round.setup.arena).tideAfter ?? 22) * TICK_RATE;
}

function rise(round: State): void {
  const since = round.tick - tideStart(round);
  if (!round.over && since === -TIDE_WARNING) emit(round, { type: 'tide', phase: 'warning' });
  if (!round.over && since === 0) emit(round, { type: 'tide', phase: 'rising' });
  if (since > 0) round.water = Math.max(0, round.water! - (TIDE.speed + TIDE.acceleration * since * DT) * DT);
}

/** The winner has won: the water holds them from here on, and the current brings them back in view. */
function float(round: State, winner: Body): void {
  const { position, velocity } = winner;
  const home = clamp(position.x, BODY_RADIUS, WIDTH - BODY_RADIUS);
  if (home !== position.x) {
    velocity.x = 0;
    position.x += clamp(home - position.x, -8, 8);
  }
  const surface = Math.max(0, round.water! - BODY_RADIUS);
  if (position.y > surface) {
    position.y = surface;
    velocity.y = Math.min(velocity.y, velocity.y * -0.35);
  }
  free(terrainOf(round), winner);
}

/** Only water knocks anyone out. Off the sides you can still hook, jump or blast your way back. */
export function isOut(round: State, { position: { y } }: Body): boolean {
  return y + BODY_RADIUS > (round.water ?? Infinity);
}

/** Rising water took them, rather than a fall: they were barely dropping. */
function tideTook(round: State, player: Body): boolean {
  return round.tick > tideStart(round) && player.velocity.y < 400 && player.position.y > round.water! - BODY_RADIUS * 2;
}

function eliminate(round: State, player: Body, place: number): void {
  detach(round, player);
  player.out = { tick: round.tick, place };
  player.position = { x: clamp(player.position.x, -OFFSTAGE, WIDTH + OFFSTAGE), y: round.water! };
  player.velocity = { x: 0, y: 0 };
  player.grounded = false;
  player.tumble = 0;
  player.influences = [];
  player.weapon = 'grenade';
  player.ammo = Infinity;
  // A moment to surface before the first balloon.
  player.cooldown = player.reload = 45;
}

function watchForSave(round: State, player: Body): void {
  if (player.danger && player.footing >= 5) {
    player.danger = false;
    emit(round, { type: 'save', seat: player.seat });
  } else if (player.influences.length && player.velocity.y > 0 && player.position.y > round.water! - 150
    && !floorBelow(round, player.position)) player.danger = true;
}
