import { isOut } from '../comeback';
import { goOut } from '../out';
import { borrowed } from '../rules';
import { alive, emit, random, type Body, type State } from '../state';
import { COUNTDOWN_TICKS, FUSE } from '../tuning';
import { arm } from '../weapons';
import type { GameEvent } from '.';
import { float } from './dry';

/** The bomb comes with their own weapon, whatever they had in hand, and both are locked for a moment. */
function handOver(round: State, player: Body): void {
  if (borrowed(player)) arm(round, player);
  player.cooldown = Math.max(player.cooldown, FUSE.lock);
  player.reload = Math.max(player.reload, FUSE.lock);
}

function assignBomb(round: State): void {
  const candidates = alive(round);
  const gone = round.players.length - candidates.length;
  if (candidates.length <= 1) {
    round.bomb = undefined;
    return;
  }
  const holder = candidates[Math.floor(random(round) * candidates.length)];
  const span = Math.max(FUSE.minNextFuse, FUSE.minFuse - gone * FUSE.hurry);
  const fuseMax = span + Math.floor(random(round) * Math.max(60, FUSE.maxFuse - FUSE.minFuse));
  round.bomb = { holder: holder.seat, fuse: fuseMax, fuseMax, cooldown: FUSE.lock };
  handOver(round, holder);
  emit(round, { type: 'tag', seat: holder.seat, position: { ...holder.position } });
}

/** Bomb Tag: everyone has the same weapon, a hammer unless the rules say otherwise. Whoever carries the ticking bomb passes it on with a hit, and can't be hit themselves. */
export const fuse: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  epilogue(round) {
    round.bomb = undefined;
    for (const winner of alive(round)) float(round, winner);
  },
  judge(round) {
    if (round.tick <= round.startsAt) return;
    if (!round.bomb) assignBomb(round);

    // 1. Check falls into the water and cuts first.
    const fallen = round.rules.deadly ? alive(round).filter(player => isOut(round, player)) : [];
    if (fallen.length) {
      goOut(round, fallen);
      if (round.bomb && fallen.some(({ seat }) => seat === round.bomb!.holder)) {
        assignBomb(round);
      }
    }

    // 2. Active bomb ticking, and passing it on.
    const { bomb } = round;
    if (bomb) {
      const holder = round.players[bomb.holder];
      if (!holder || holder.out) {
        assignBomb(round);
      } else {
        if (bomb.cooldown > 0) bomb.cooldown -= 1;
        // Only a hit with what the holder has in hand passes it on.
        if (bomb.cooldown <= 0) {
          const bonks = round.events.flatMap(event =>
            (event.type === 'hit' && event.weapon === holder.weapon && event.by === bomb.holder && event.seat !== bomb.holder && !round.players[event.seat].out ? [event] : []));
          // One blast can hit several: it goes to whoever got the most of it.
          const hardest = bonks.filter(({ power }) => power === Math.max(...bonks.map(bonk => bonk.power)));
          const bonked = hardest[hardest.length > 1 ? Math.floor(random(round) * hardest.length) : 0];
          if (bonked) {
            const tagged = round.players[bonked.seat];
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
          goOut(round, [victim], () => 'blast', true);
          assignBomb(round);
        }
      }
    }
  },
};
