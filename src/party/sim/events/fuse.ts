import { clamp, distance, vec } from '@hookblast/physics';
import { creditFor } from '../combat';
import { isOut } from '../comeback';
import { detach } from '../hooks';
import { borrowed } from '../rules';
import { alive, emit, random, type Body, type State } from '../state';
import { BODY_RADIUS, COUNTDOWN_TICKS, FUSE, OFFSTAGE } from '../tuning';
import { arm } from '../weapons';
import type { GameEvent } from '.';
import { float } from './dry';

/** Without water, whoever is out waits this far below the map. */
const BELOW = 220;

/** The bomb comes with their own weapon, whatever they had in hand, and both are locked for a moment. */
function handOver(round: State, player: Body): void {
  if (borrowed(player)) arm(round, player);
  player.cooldown = Math.max(player.cooldown, FUSE.lock);
  player.reload = Math.max(player.reload, FUSE.lock);
}

function assignBomb(round: State, shrink = 0): void {
  const candidates = alive(round);
  if (candidates.length <= 1) {
    round.bomb = undefined;
    return;
  }
  const holder = candidates[Math.floor(random(round) * candidates.length)];
  const span = Math.max(FUSE.minNextFuse, FUSE.minFuse - shrink);
  const fuseMax = span + Math.floor(random(round) * Math.max(60, FUSE.maxFuse - FUSE.minFuse));
  round.bomb = { holder: holder.seat, fuse: fuseMax, fuseMax, cooldown: FUSE.lock };
  handOver(round, holder);
  emit(round, { type: 'tag', seat: holder.seat, position: { ...holder.position } });
}

function eliminate(round: State, victims: Body[], how: 'blast' | 'water'): void {
  const remaining = alive(round).length;
  const place = remaining - victims.length + 1;
  for (const player of victims) {
    detach(round, player);
    const credit = how === 'water' ? creditFor(round, player) : undefined;
    const x = clamp(player.position.x, -OFFSTAGE, round.size.width + OFFSTAGE);
    const at = { x, y: player.position.y };
    player.out = { tick: round.tick, place };
    player.velocity = vec();
    player.wobble = 0;
    player.position = { x, y: round.water ?? round.size.height + BELOW };
    emit(round, {
      type: 'splash', seat: player.seat,
      by: credit?.by,
      how: how === 'blast' ? 'blast' : credit?.how ?? 'slip',
      position: at,
    });
  }
}

/** Bomb Tag: whoever carries the ticking bomb has a weapon to pass it on, a hammer unless the rules say otherwise, everyone else has a hook and their legs. */
export const fuse: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  epilogue(round) {
    round.bomb = undefined;
    for (const winner of alive(round)) float(round, winner);
  },
  judge(round) {
    if (round.tick <= round.startsAt) return;
    if (!round.bomb) assignBomb(round, 0);

    // 1. Check falls into the water and cuts first.
    const fallen = alive(round).filter(player => isOut(round, player));
    if (fallen.length) {
      eliminate(round, fallen, 'water');
      if (round.bomb && fallen.some(({ seat }) => seat === round.bomb!.holder)) {
        const gone = round.players.length - alive(round).length;
        assignBomb(round, gone * 60);
      }
    }

    // 2. Active bomb ticking, carrier speed boost, and passing it on.
    const { bomb } = round;
    if (bomb) {
      const holder = round.players[bomb.holder];
      if (!holder || holder.out) {
        const gone = round.players.length - alive(round).length;
        assignBomb(round, gone * 60);
      } else {
        if (bomb.cooldown > 0) bomb.cooldown -= 1;
        // Slight speed boost for the bomb carrier so chasing feels great.
        if (Math.abs(holder.velocity.x) > 40) {
          holder.velocity.x += Math.sign(holder.velocity.x) * FUSE.holderBoost;
        }
        // Pass by a hit with what the holder has in hand, or close body tag.
        if (bomb.cooldown <= 0) {
          const bonks = round.events.flatMap(event =>
            (event.type === 'hit' && event.weapon === holder.weapon && event.by === bomb.holder && event.seat !== bomb.holder && !round.players[event.seat].out ? [event] : []));
          // One blast can hit several: it goes to whoever got the most of it.
          const hardest = bonks.filter(({ power }) => power === Math.max(...bonks.map(bonk => bonk.power)));
          const bonked = hardest[hardest.length > 1 ? Math.floor(random(round) * hardest.length) : 0];
          const tagged = bonked ? round.players[bonked.seat]
            : alive(round).find(other => other.seat !== bomb.holder && distance(other.position, holder.position) < BODY_RADIUS * 2.25);
          if (tagged) {
            bomb.holder = tagged.seat;
            handOver(round, tagged);
            bomb.cooldown = FUSE.lock;
            bomb.fuse = Math.max(bomb.fuse, FUSE.mercy);
            emit(round, { type: 'tag', seat: tagged.seat, by: holder.seat, position: { ...tagged.position } });
          }
        }
        bomb.fuse -= 1;
        if (bomb.fuse <= 0) {
          const victim = round.players[bomb.holder];
          emit(round, { type: 'blast', position: { ...victim.position }, radius: 220, weapon: 'grenade', owner: victim.seat });
          eliminate(round, [victim], 'blast');
          const gone = round.players.length - alive(round).length;
          assignBomb(round, gone * 75);
        }
      }
    }

    const left = alive(round);
    if (left.length <= 1) {
      round.over = true;
      round.bomb = undefined;
      round.winners = left.map(({ seat }) => seat);
      emit(round, { type: 'over' });
    }
  },
};
