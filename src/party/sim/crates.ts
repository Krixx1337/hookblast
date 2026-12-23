import { distance, movingCircleContact, normalizeOrZero, scale, sub } from '@hookblast/physics';
import { discOf, forsake, type Disc } from './boomerangs';
import { dropHook } from './hooks';
import type { Sweep } from './motion';
import { floorBelow } from './queries';
import type { CrateRules } from './rules';
import { alive, emit, random, type Body, type State } from './state';
import { supportOf, terrainOf } from './terrain';
import { CRATE, DT, SIDE_MARGIN, TUNING } from './tuning';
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
      forsake(round, taker.seat);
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

/** Hook a crate to pull it in, or your own boomerang off the floor. Anybody on the way can snatch a crate. */
export function reelCrates(round: State, sweeps: readonly Sweep[]): void {
  for (const { player, from, to } of sweeps) {
    const item = itemsFor(round, player).find(({ position }) =>
      movingCircleContact({ start: from, end: to }, { start: position, end: position }, CRATE.radius + 6) !== undefined);
    if (!item || terrainOf(round).bodies.castSegment(from, item.position)) continue;
    player.reeling = item.id;
    player.hookedTo = undefined;
    player.hook.phase = 'attached';
  }
  for (const player of alive(round)) {
    if (player.reeling === undefined) continue;
    const item = itemsFor(round, player).find(({ id }) => id === player.reeling);
    if (!item) dropHook(round, player);
    else if (player.hook.phase === 'idle') player.reeling = undefined;
    else {
      const pull = scale(normalizeOrZero(sub(player.position, item.position)), CRATE.reelSpeed);
      const crate = 'falling' in item;
      const half = crate ? { x: CRATE.radius, y: CRATE.radius } : TUNING.bodyHalfSize;
      item.position = terrainOf(round).bodies.moveBox(item.position, pull, half, DT).position;
      if (crate) item.falling = true;
      else item.velocity = { x: 0, y: 0 };
      player.hook.position = { ...item.position };
    }
  }
}

/** What this player's hook can reel in. */
function itemsFor(round: State, { seat }: Body): (Crate | Disc)[] {
  const disc = discOf(round, seat);
  return disc?.resting ? [...round.crates, disc] : round.crates;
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
