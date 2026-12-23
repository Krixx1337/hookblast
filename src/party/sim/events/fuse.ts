import { distance, vec } from '@hookblast/physics';
import { creditFor } from '../combat';
import { dropHook } from '../hooks';
import { alive, emit, random, type Body, type State } from '../state';
import { BODY_RADIUS, COUNTDOWN_TICKS, FUSE, SIDE_MARGIN } from '../tuning';
import { WIDTH } from '../types';
import { equip } from '../weapons';
import type { GameEvent } from '.';

const giveHammers = (round: State): void => {
  for (const player of alive(round)) {
    if (player.weapon !== 'hammer') equip(player, 'hammer');
    player.ammo = Infinity;
  }
};

function assignBomb(round: State, shrink = 0): void {
  const candidates = alive(round);
  if (candidates.length <= 1) {
    round.bomb = undefined;
    return;
  }
  const holder = candidates[Math.floor(random(round) * candidates.length)];
  const span = Math.max(FUSE.minNextFuse, FUSE.minFuse - shrink);
  const fuseMax = span + Math.floor(random(round) * Math.max(60, FUSE.maxFuse - FUSE.minFuse));
  round.bomb = { holder: holder.seat, fuse: fuseMax, fuseMax, cooldown: FUSE.passCooldown };
  emit(round, { type: 'touch', seat: holder.seat, position: { ...holder.position }, power: 600, smash: false });
}

function eliminate(round: State, victims: Body[], how: 'blast' | 'water'): void {
  const remaining = alive(round).length;
  const place = remaining - victims.length + 1;
  for (const player of victims) {
    dropHook(round, player);
    if (player.heldBy !== undefined) dropHook(round, round.players[player.heldBy]);
    const credit = how === 'water' ? creditFor(round, player) : undefined;
    const at = { ...player.position };
    player.out = { tick: round.tick, place };
    player.velocity = vec();
    player.wobble = 0;
    player.position.x = Math.max(BODY_RADIUS, Math.min(WIDTH - BODY_RADIUS, player.position.x));
    player.position.y = round.water !== undefined ? round.water : 1300;
    emit(round, {
      type: 'splash', seat: player.seat,
      by: credit?.by,
      how: how === 'blast' ? 'blast' : credit?.how ?? 'slip',
      position: at,
    });
  }
}

/** Bomb Tag: whoever carries the ticking bomb has a hammer to pass it on, everyone else has a hook and their legs. */
export const fuse: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  start(round) {
    round.crateSpots = [];
    giveHammers(round);
  },
  epilogue(round) {
    round.bomb = undefined;
    for (const player of alive(round)) {
      player.position.x = Math.max(BODY_RADIUS, Math.min(WIDTH - BODY_RADIUS, player.position.x));
      if (round.water !== undefined && player.position.y + BODY_RADIUS > round.water) {
        player.position.y = round.water - BODY_RADIUS;
        player.velocity.y = Math.min(0, player.velocity.y);
      }
    }
  },
  judge(round) {
    giveHammers(round);
    if (round.tick <= round.startsAt) return;
    if (!round.bomb) assignBomb(round, 0);

    // 1. Check water/side falls first.
    const fallen = alive(round).filter(({ position: { x, y } }) =>
      y + BODY_RADIUS > (round.water ?? Infinity) || x < -SIDE_MARGIN || x > WIDTH + SIDE_MARGIN);
    if (fallen.length) {
      eliminate(round, fallen, 'water');
      if (round.bomb && fallen.some(({ seat }) => seat === round.bomb!.holder)) {
        const gone = round.players.length - alive(round).length;
        assignBomb(round, gone * 60);
      }
    }

    // 2. Active bomb ticking, carrier speed boost, and hammer/body pass.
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
        // Pass via Hammer bonk by the holder, or close body tag.
        if (bomb.cooldown <= 0) {
          const bonked = round.events.find((event): event is Extract<typeof event, { type: 'hit' }> =>
            event.type === 'hit' && event.weapon === 'hammer' && event.by === bomb.holder && event.seat !== bomb.holder && !round.players[event.seat].out);
          const tagged = bonked ? round.players[bonked.seat]
            : alive(round).find(other => other.seat !== bomb.holder && distance(other.position, holder.position) < BODY_RADIUS * 2.25);
          if (tagged) {
            bomb.holder = tagged.seat;
            bomb.cooldown = FUSE.passCooldown;
            // Brief swing lock on the newly tagged player so the passer can get away instead of instant hammer spam.
            tagged.cooldown = Math.max(tagged.cooldown, 45);
            tagged.reload = Math.max(tagged.reload, 45);
            // Give a mercy bump if fuse is nearly 0 so the newly tagged player has time past the pass cooldown.
            if (bomb.fuse < FUSE.passCooldown + 30) bomb.fuse = FUSE.passCooldown + 30;
            emit(round, { type: 'touch', seat: tagged.seat, position: { ...tagged.position }, power: 900, smash: !!bonked });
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
