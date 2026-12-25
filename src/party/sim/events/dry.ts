import { clamp } from '@hookblast/physics';
import { arenaOf } from '../arenas';
import { creditFor, forgetInfluences } from '../combat';
import { isOut } from '../comeback';
import { detach } from '../hooks';
import { floorBelow } from '../queries';
import { sidesOf, winnersWith } from '../rules';
import { alive, emit, type Body, type State } from '../state';
import { free, terrainOf } from '../terrain';
import { BODY_RADIUS, COUNTDOWN_TICKS, DT, OFFSTAGE, TICK_RATE } from '../tuning';
import { equip } from '../weapons';
import type { GameEvent } from '.';

const TIDE_WARNING = 3 * TICK_RATE;
/** The water starts slowly and speeds up, so even the top anchors go under within about 20 seconds. */
const TIDE = { speed: 12, acceleration: 2.6 };

export const dry: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  start(round) {
    const { twist, standings } = round.setup;
    if (twist === 'bounty') {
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
  },
  judge(round) {
    rise(round);
    forgetInfluences(round);
    const fallen = alive(round).filter(player => isOut(round, player));
    const place = alive(round).length - fallen.length + 1;
    // Credit everyone first: two going down together may be holding each other.
    const credits = fallen.map(player => creditFor(round, player));
    fallen.forEach((player, i) => {
      const { x, y } = player.position;
      const position = { x: clamp(x, -OFFSTAGE, round.size.width + OFFSTAGE), y: Math.min(y, surfaceOf(round)) };
      emit(round, {
        type: 'splash', seat: player.seat, by: credits[i]?.by, how: credits[i]?.how ?? (tideTook(round, player) ? 'tide' : 'slip'),
        ...(credits[i]?.trick && { trick: credits[i]!.trick }), position,
      });
      eliminate(round, player, place);
    });
    for (const player of alive(round)) watchForSave(round, player);

    const left = alive(round);
    if (sidesOf(round, left.map(({ seat }) => seat)) > 1) return;
    round.over = true;
    round.winners = winnersWith(round, (left.length ? left : fallen).map(({ seat }) => seat));
    emit(round, { type: 'over' });
  },
  epilogue(round) {
    rise(round);
    for (const winner of alive(round)) float(round, winner);
  },
};

/** The surface. A map without water gets some from below the picture, once the tide comes. */
const surfaceOf = ({ water, size }: State): number => water ?? size.height;

export function tideStart(round: State): number {
  return round.startsAt + (arenaOf(round.setup.arena).tideAfter ?? 16) * TICK_RATE;
}

function rise(round: State): void {
  const since = round.tick - tideStart(round);
  if (!round.over && since === -TIDE_WARNING) emit(round, { type: 'tide', phase: 'warning' });
  if (!round.over && since === 0) emit(round, { type: 'tide', phase: 'rising' });
  if (since > 0) round.water = Math.max(0, surfaceOf(round) - (TIDE.speed + TIDE.acceleration * since * DT) * DT);
}

/** The winner has won: the water holds them from here on, and the current brings them back in view. */
export function float(round: State, winner: Body): void {
  const { position, velocity } = winner;
  const home = clamp(position.x, BODY_RADIUS, round.size.width - BODY_RADIUS);
  if (home !== position.x) {
    velocity.x = 0;
    position.x += clamp(home - position.x, -8, 8);
  }
  const surface = Math.max(0, surfaceOf(round) - BODY_RADIUS);
  if (position.y > surface) {
    position.y = surface;
    velocity.y = Math.min(velocity.y, velocity.y * -0.35);
  }
  free(terrainOf(round), winner);
}

/** Rising water took them, rather than a fall: they were barely dropping. */
function tideTook(round: State, player: Body): boolean {
  return round.tick > tideStart(round) && player.velocity.y < 400 && player.position.y > surfaceOf(round) - BODY_RADIUS * 2;
}

function eliminate(round: State, player: Body, place: number): void {
  detach(round, player);
  player.out = { tick: round.tick, place };
  player.position = { x: clamp(player.position.x, -OFFSTAGE, round.size.width + OFFSTAGE), y: surfaceOf(round) };
  player.velocity = { x: 0, y: 0 };
  player.grounded = false;
  player.tumble = 0;
  player.influences = [];
  equip(player, 'grenade');
  // A moment to surface before the first balloon.
  player.cooldown = player.reload = 45;
}

function watchForSave(round: State, player: Body): void {
  if (player.danger && player.footing >= 5) {
    player.danger = false;
    emit(round, { type: 'save', seat: player.seat });
  } else if (player.influences.length && player.velocity.y > 0 && player.position.y > surfaceOf(round) - 150
    && !floorBelow(round, player.position)) player.danger = true;
}
