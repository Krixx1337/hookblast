import { distance, movingCircleContact, normalizeOrZero, scale, sub } from '@hookblast/physics';
import { dropHook } from './hooks';
import type { Sweep } from './motion';
import { floorBelow } from './queries';
import { alive, emit, random, type State } from './state';
import { supportOf, terrainOf } from './terrain';
import { CRATE, DT, SIDE_MARGIN } from './tuning';
import { WIDTH, type Crate } from './types';
import { equip } from './weapons';

const KINDS: Crate['weapon'][] = ['scatter', 'vortex', 'hammer', 'blade'];

export function stepCrates(round: State, spots: readonly number[]): void {
  if (spots.length && round.tick >= round.nextCrate) {
    const gap = round.setup.event === 'volley' ? 540 : 330;
    round.nextCrate = round.tick + gap + Math.floor(random(round) * 180);
    const { event, twist } = round.setup;
    const single = event === 'volley' || event === 'dry' && twist !== 'crates';
    if (round.crates.length < (single ? 1 : 2)) drop(round, spots);
  }
  round.crates = round.crates.filter(crate => {
    fall(round, crate);
    const taker = alive(round)
      .filter(player => distance(player.position, crate.position) < CRATE.reach)
      .sort((a, b) => distance(a.position, crate.position) - distance(b.position, crate.position))[0];
    if (taker) {
      equip(taker, crate.weapon);
      if (round.setup.event === 'volley' && crate.weapon === 'grenade') {
        taker.powerUntil = round.tick + 360;
      }
      emit(round, { type: 'pickup', seat: taker.seat, weapon: crate.weapon });
      return false;
    }
    const { x, y } = crate.position;
    if (y <= (round.water ?? Infinity) && x > -SIDE_MARGIN && x < WIDTH + SIDE_MARGIN) return true;
    emit(round, { type: 'crate', id: crate.id, action: 'lost', position: { ...crate.position } });
    return false;
  });
}

/** Hook a crate to pull it in. Anybody on the way can snatch it. */
export function reelCrates(round: State, sweeps: readonly Sweep[]): void {
  for (const { player, from, to } of sweeps) {
    const crate = round.crates.find(({ position }) =>
      movingCircleContact({ start: from, end: to }, { start: position, end: position }, CRATE.radius + 6) !== undefined);
    if (!crate || terrainOf(round).bodies.castSegment(from, crate.position)) continue;
    player.reeling = crate.id;
    player.hookedTo = undefined;
    player.hook.phase = 'attached';
  }
  for (const player of alive(round)) {
    if (player.reeling === undefined) continue;
    const crate = round.crates.find(({ id }) => id === player.reeling);
    if (!crate) dropHook(round, player);
    else if (player.hook.phase === 'idle') player.reeling = undefined;
    else {
      const pull = scale(normalizeOrZero(sub(player.position, crate.position)), CRATE.reelSpeed);
      const half = { x: CRATE.radius, y: CRATE.radius };
      crate.position = terrainOf(round).bodies.moveBox(crate.position, pull, half, DT).position;
      crate.falling = true;
      player.hook.position = { ...crate.position };
    }
  }
}

function drop(round: State, spots: readonly number[]): void {
  // In Sky Volley, crates drop the timed Rocket powerup; otherwise pick a different crate weapon than last time.
  let weapon: Crate['weapon'];
  if (round.setup.event === 'volley') {
    weapon = 'grenade';
  } else {
    const others = round.lastCrate ? KINDS.filter(kind => kind !== round.lastCrate) : KINDS;
    const pool = random(round) < 0.75 ? others : KINDS;
    weapon = pool[Math.floor(random(round) * pool.length)];
  }
  round.lastCrate = weapon;
  const floored = spots.filter(x => floorBelow(round, { x, y: 0 }));
  const choice = floored.length ? floored : spots;
  const crate: Crate = {
    id: round.nextId++, weapon, falling: true,
    position: { x: choice[Math.floor(random(round) * choice.length)], y: round.setup.event === 'volley' ? 36 : -CRATE.radius },
  };
  round.crates.push(crate);
  emit(round, { type: 'crate', id: crate.id, action: 'drop', position: { ...crate.position } });
}

function fall(round: State, crate: Crate): void {
  const half = { x: CRATE.radius, y: CRATE.radius };
  const world = terrainOf(round).bodies;
  // supportOf measures from a player's centre to their feet.
  const feet = { x: crate.position.x, y: crate.position.y + CRATE.radius - 14 };
  const carrier = supportOf(round, feet)?.velocity;
  const moved = world.moveBox(crate.position, { x: carrier?.x ?? 0, y: CRATE.fallSpeed }, half, DT);
  crate.position = moved.position;
  if (crate.falling && moved.grounded) emit(round, { type: 'crate', id: crate.id, action: 'land', position: { ...crate.position } });
  crate.falling = !moved.grounded;
}
