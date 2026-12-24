import { distance, movingCircleContact, normalizeOrZero, scale, sub } from '@hookblast/physics';
import { forsake, mayTake, type Disc } from './boomerangs';
import { dropHook } from './hooks';
import type { Sweep } from './motion';
import { floorBelow } from './queries';
import { kitOf, sameKit, type CrateRules } from './rules';
import { alive, emit, random, type Body, type State } from './state';
import { supportOf, terrainOf } from './terrain';
import { BODY_HALF, CRATE, DT, SIDE_MARGIN } from './tuning';
import { WIDTH, type Crate } from './types';
import { equip } from './weapons';
import { oneThrowMod } from './weapons/boomerang';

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
      .filter(player => !busy(round, player) && distance(player.position, crate.position) < CRATE.reach)
      .sort((a, b) => distance(a.position, crate.position) - distance(b.position, crate.position))[0];
    if (taker) {
      open(round, taker, crate);
      taker.ammo = rules?.shots ?? taker.ammo;
      const nextThrow = taker.weapon === round.rules.weapon && oneThrowMod(taker);
      const timed = !nextThrow && (round.rules.endless || taker.ammo === Infinity) && !sameKit(taker, round.rules);
      const lasts = rules?.lasts ?? (timed ? CRATE.lasts : undefined);
      taker.kitUntil = lasts === undefined ? undefined : round.tick + lasts;
      const { weapon, mod } = crate;
      emit(round, { type: 'pickup', seat: taker.seat, weapon, ...(mod && { mod }) });
      return false;
    }
    const { x, y } = crate.position;
    if (y <= (round.water ?? Infinity) && x > -SIDE_MARGIN && x < WIDTH + SIDE_MARGIN) return true;
    emit(round, { type: 'crate', id: crate.id, action: 'lost', position: { ...crate.position } });
    return false;
  });
}

/** Whoever has the bomb needs both hands for the hammer. */
const busy = ({ rules, bomb }: State, { seat }: Body): boolean => rules.carrierOnly && bomb?.holder === seat;

function open(round: State, taker: Body, { weapon, mod }: Crate): void {
  const keepsDiscs = weapon === 'boomerang' && mod !== undefined && taker.weapon === weapon;
  const ammo = taker.ammo;
  if (!keepsDiscs) forsake(round, taker.seat);
  equip(taker, weapon, mod);
  if (keepsDiscs) taker.ammo = Math.max(taker.ammo, ammo);
  else if (weapon === 'boomerang') taker.hand = Math.max(1, taker.hand!);
}

/** Hook a crate to pull it in, or a boomerang off the floor: your own, or one anybody may take. Whoever is on the way can snatch it. */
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
      const half = crate ? { x: CRATE.radius, y: CRATE.radius } : BODY_HALF;
      item.position = terrainOf(round).bodies.moveBox(item.position, pull, half, DT).position;
      if (crate) item.falling = true;
      else item.velocity = { x: 0, y: 0 };
      player.hook.position = { ...item.position };
    }
  }
}

/** What this player's hook can reel in. */
function itemsFor(round: State, player: Body): (Crate | Disc)[] {
  const discs = round.shots.filter(shot => shot.kind === 'boomerang' && shot.resting && mayTake(round, player, shot as Disc)) as Disc[];
  return [...round.crates, ...discs];
}

/** How high a crate starts: `from`, or right under the roof where there is one, or it would end up on top. */
function startOver({ blocks }: State, x: number, from: number): number {
  const roofs = blocks.filter(({ kind, broken, ...roof }) => !broken && kind !== 'anchor' && kind !== 'weight' && roof.y <= 0 && roof.x < x + CRATE.radius && roof.x + roof.width > x - CRATE.radius);
  return Math.max(from, ...roofs.map(({ y, height }) => y + height + CRATE.radius));
}

function drop(round: State, { weapons, rare, from }: CrateRules, spots: readonly number[]): void {
  const kits = weapons.map(kitOf);
  // Among different weapons, usually pick a different one than last time.
  const mixed = kits.some(kit => kit.weapon !== kits[0].weapon);
  const pool = mixed && random(round) < 0.75 ? kits.filter(kit => kit.weapon !== round.lastCrate) : kits;
  let kit = pool[pool.length > 1 || mixed ? Math.floor(random(round) * pool.length) : 0];
  if (rare && random(round) < rare.odds) kit = rare;
  if (!kit) return;
  const { weapon, mod } = kit;
  round.lastCrate = weapon;
  const floored = spots.filter(x => floorBelow(round, { x, y: startOver(round, x, 0) }));
  const choice = floored.length ? floored : spots;
  const x = choice[Math.floor(random(round) * choice.length)];
  const crate: Crate = {
    id: round.nextId++, weapon, ...(mod && { mod }), falling: true,
    position: { x, y: startOver(round, x, from) },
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
