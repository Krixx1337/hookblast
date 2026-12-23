import { distance, movingCircleContact, normalizeOrZero, scale, sub } from '@hookblast/physics';
import { dropHook } from './hooks';
import type { Sweep } from './motion';
import { floorBelow } from './queries';
import type { CrateRules } from './rules';
import { alive, emit, random, type State } from './state';
import { supportOf, terrainOf } from './terrain';
import { CRATE, DT, SIDE_MARGIN } from './tuning';
import { WIDTH, type Crate } from './types';
import { equip } from './weapons';

export function stepCrates(round: State, spots: readonly number[]): void {
  const rules = round.rules.crates;
  if (rules && spots.length && round.tick >= round.nextCrate) {
    const [gap, more] = rules.gap;
    round.nextCrate = round.tick + gap + Math.floor(random(round) * more);
    if (round.crates.length < rules.most) drop(round, rules, spots);
  }
  round.crates = round.crates.filter(crate => {
    fall(round, crate);
    const taker = alive(round)
      .filter(player => distance(player.position, crate.position) < CRATE.reach)
      .sort((a, b) => distance(a.position, crate.position) - distance(b.position, crate.position))[0];
    if (taker) {
      equip(taker, crate.weapon);
      if (rules?.lasts) taker.powerUntil = round.tick + rules.lasts;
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

function drop(round: State, { weapons, from }: CrateRules, spots: readonly number[]): void {
  let [weapon] = weapons;
  if (weapons.length > 1) {
    // Usually a different one than last time.
    const pool = random(round) < 0.75 ? weapons.filter(kind => kind !== round.lastCrate) : weapons;
    weapon = pool[Math.floor(random(round) * pool.length)];
  }
  round.lastCrate = weapon;
  const floored = spots.filter(x => floorBelow(round, { x, y: 0 }));
  const choice = floored.length ? floored : spots;
  const crate: Crate = {
    id: round.nextId++, weapon, falling: true,
    position: { x: choice[Math.floor(random(round) * choice.length)], y: from },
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
