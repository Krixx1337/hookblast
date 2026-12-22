import { length, normalizeOrZero, scale, sub, type Vec2 } from '@hookblast/physics';
import { explode, influence } from '../combat';
import { addShot, alive, emit, type State } from '../state';
import { DT, VORTEX } from '../tuning';
import type { Seat } from '../types';
import type { Weapon } from '.';

export const vortex: Weapon = {
  reload: VORTEX.reload,
  shots: VORTEX.shots,
  fire: (round, { seat, position, aim }) => addShot(round, 'vortex', seat, position, scale(aim, VORTEX.speed)),
};

export function openVortex(round: State, position: Vec2, owner: Seat): void {
  const id = round.nextId++;
  round.vortexes.push({
    id, owner, position: { ...position }, radius: VORTEX.reach, openedAt: round.tick, until: round.tick + VORTEX.openTicks,
  });
  emit(round, { type: 'vortex', id, action: 'open', position: { ...position } });
}

/** Speed the pull adds this tick. It fades near the middle, so bodies swing past instead of sticking. */
export function vortexPull(center: Vec2, position: Vec2): Vec2 {
  const offset = sub(center, position);
  const distance = length(offset);
  if (distance > VORTEX.reach) return { x: 0, y: 0 };
  return scale(normalizeOrZero(offset), VORTEX.pull * DT * Math.min(1, distance / 60));
}

export function stepVortexes(round: State): void {
  for (const { owner, position } of round.vortexes) {
    for (const player of alive(round)) {
      const pull = vortexPull(position, player.position);
      if (!pull.x && !pull.y) continue;
      player.velocity.x += pull.x;
      player.velocity.y += pull.y;
      if (player.seat === owner) continue;
      // Slippery feet and weak steering: a rival has to jump or hook out.
      player.tumble = Math.max(player.tumble, 10);
      const last = player.influences.at(-1);
      if (last?.by === owner && last.strength === 400) last.tick = round.tick;
      else influence(round, player, owner, 'blast', 400);
    }
    for (const shot of round.shots) {
      const pull = vortexPull(position, shot.position);
      shot.velocity.x += pull.x;
      shot.velocity.y += pull.y;
    }
  }
  const done = round.vortexes.filter(({ until }) => until <= round.tick);
  if (!done.length) return;
  round.vortexes = round.vortexes.filter(({ until }) => until > round.tick);
  for (const { id, owner, position } of done) {
    emit(round, { type: 'vortex', id, action: 'pop', position: { ...position } });
    // Whatever it swallowed goes off with it.
    const caught = round.shots.filter(shot => shot.kind === 'grenade' && length(sub(shot.position, position)) < VORTEX.reach);
    round.shots = round.shots.filter(shot => !caught.includes(shot));
    explode(round, position, owner, 'vortex');
    for (const shot of caught) explode(round, shot.position, owner, 'grenade');
  }
}
