import { distance, normalizeOrZero, scale, sub } from '@hookblast/physics';
import { forsake, mayTake, type Disc } from './boomerangs';
import { dropHook } from './hooks';
import { hookPasses, type Sweep } from './motion';
import { floorBelow } from './queries';
import { draw } from './pools';
import { kitOf, sameKit, type CrateRules } from './rules';
import { alive, emit, random, type Body, type State } from './state';
import { supportOf, terrainOf } from './terrain';
import { BELT, BODY_HALF, CRATE, DT, SIDE_MARGIN } from './tuning';
import type { Crate } from './types';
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
      const nextThrow = taker.weapon === taker.own.weapon && oneThrowMod(taker);
      const timed = !nextThrow && (round.rules.endless || taker.ammo === Infinity) && !sameKit(taker, taker.own);
      const lasts = rules?.lasts ?? (timed ? CRATE.lasts : undefined);
      taker.kitUntil = lasts === undefined ? undefined : round.tick + lasts;
      const { weapon, mod } = crate;
      emit(round, { type: 'pickup', seat: taker.seat, weapon, ...(mod && { mod }) });
      return false;
    }
    const { x, y } = crate.position;
    if (y <= (round.water ?? Infinity) && x > -SIDE_MARGIN && x < round.size.width + SIDE_MARGIN) return true;
    emit(round, { type: 'crate', id: crate.id, action: 'lost', position: { ...crate.position } });
    return false;
  });
}

/** Whoever has the bomb needs both hands for passing it on. */
const busy = ({ bomb }: State, { seat }: Body): boolean => bomb?.holder === seat;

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
  for (const sweep of sweeps) {
    const { player, from } = sweep;
    const item = itemsFor(round, player).find(({ position }) => hookPasses(sweep, position, CRATE.radius + 6));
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

function drop(round: State, { pool, from }: CrateRules, spots: readonly number[]): void {
  // Among different weapons, usually pick a different one than last time.
  const mixed = new Set(pool.map(choice => kitOf(choice).weapon)).size > 1;
  const { weapon, mod } = kitOf(draw(round, pool, mixed && random(round) < 0.75 ? pool.filter(choice => kitOf(choice).weapon !== round.lastCrate) : pool));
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
  const support = supportOf(round, feet);
  const carrierX = (support?.velocity?.x ?? 0) + (support?.kind === 'belt' ? (support.beltSpeed ?? BELT.speed) : 0);
  const moved = world.moveBox(crate.position, { x: carrierX, y: CRATE.fallSpeed }, half, DT);
  crate.position = moved.position;
  if (crate.falling && moved.grounded) emit(round, { type: 'crate', id: crate.id, action: 'land', position: { ...crate.position } });
  crate.falling = !moved.grounded;
}
