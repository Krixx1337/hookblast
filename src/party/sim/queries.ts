import {
  add, distance, normalizeOrZero, scale, type Vec2,
} from '@hookblast/physics';
import { hookPasses, thrown } from './motion';
import { paceOf, physicsAt } from './physics';
import { flyShot, grenadeFrom, isFired, shotTargets, shotNumbers } from './shots';
import { mates } from './rules';
import type { State } from './state';
import { blockAt, shareTerrain, supportOf, terrainOf } from './terrain';
import { BODY_RADIUS, CATCH, DT, HOOK_GRAB_RADIUS, HURT_RADIUS, MUZZLE, TICK_RATE, VOLLEY } from './tuning';
import type { Block, Player, Round, Seat, Shot } from './types';

export { dropOf, holdersOf, loadOver, type Drop, type Overhead } from './hazards/timber';

/** Cheap questions about a round, mainly for bots. None of them change it. */

/** The first floor under a point, and how far down it is from a body there. */
export function floorUnder(round: Round, { x, y }: Vec2): { y: number; gap: number; block: Block } | undefined {
  let best: Block | undefined;
  for (const block of round.blocks) {
    if (block.broken || block.kind === 'anchor' || block.kind === 'weight') continue;
    if (x + BODY_RADIUS <= block.x || x - BODY_RADIUS >= block.x + block.width || block.y < y + BODY_RADIUS - 3) continue;
    if (!best || block.y < best.y) best = block;
  }
  if (!best || best.y >= (round.water ?? Infinity)) return undefined;
  return { y: best.y, gap: best.y - y - BODY_RADIUS, block: best };
}

/** Where a meteor is going to land: the first thing solid under it, or the lava. */
export function landingOf(round: Round, { x, y }: Vec2): number {
  const bottom = Math.max(y, round.water ?? round.size.height);
  return y + (bottom - y) * (terrainOf(round).bodies.castSegment({ x, y }, { x, y: bottom })?.fraction ?? 1);
}

/** Everybody this player is up against, also those who are out or caught. */
export const against = (round: Round, seat: Seat): Player[] => round.players.filter(player => player.seat !== seat && !mates(round, seat, player.seat));

export const floorBelow = (round: Round, position: Vec2): boolean => floorUnder(round, position) !== undefined;

/** What this player stands on right now. */
export const standingOn = (round: Round, seat: Seat): Block | undefined => supportOf(round, round.players[seat].position, 5);

/** zCatch: everyone this player has caught, first one first. */
export const catchesOf = (round: Round, seat: Seat): Seat[] => round.players
  .filter(({ caught }) => caught?.by === seat).sort((a, b) => a.caught!.tick - b.caught!.tick).map(player => player.seat);

/** zCatch: time is running out, and nobody is freed any more. */
export const finalCatch = ({ rules, clock }: Round): boolean => rules.goal.counts === 'held' && clock !== undefined && clock <= CATCH.final * TICK_RATE;

export interface ShotTrace {
  /** Where it goes off or the forecast stops, and after how many ticks. */
  position: Vec2;
  ticks: number;
  /** The player it runs into, if any. Players are taken to stand still. */
  hits?: Seat;
  path: Vec2[];
}

/** Four seconds covers a full stock grenade or balloon flight. */
const FORECAST_TICKS = 240;

/** Where a shot fired now would go, up to `maxTicks` or four seconds. `charge` is how far a spear is wound up. */
export function traceShot(round: Round, seat: Seat, aim: Vec2, kind: Shot['kind'] = 'grenade', maxTicks?: number, charge = 0): ShotTrace {
  // Its own event list keeps bounces out of the real one.
  const state = { ...round, events: [] } as unknown as State;
  shareTerrain(round, state);
  const { position } = round.players[seat];
  const { speed, life } = shotNumbers(round, position, kind);
  const limit = maxTicks ?? Math.ceil(shotLife(round, position, kind, life));
  const longest = Math.max(0, Math.min(Math.floor(limit), FORECAST_TICKS)) || 0;
  const shot: Shot = isFired(kind) ? grenadeFrom(round, seat, position, aim, undefined, kind)
    : { id: -1, kind, owner: seat, age: 0, position: { ...position }, velocity: scale(normalizeOrZero(aim), speed) };
  if (kind === 'spear') shot.velocity = scale(normalizeOrZero(aim), paceOf(physicsAt(round, position).spear, charge));
  const targets = shotTargets(state).filter(({ id }) => id !== seat && !mates(round, id, seat));
  const path = [{ ...position }];
  for (let ticks = 1; ticks <= longest; ticks++) {
    // A bot decides after the tick advances, and a fresh shot moves on that same tick.
    state.tick = round.tick + ticks - 1;
    const from = shot.position;
    const done = flyShot(state, shot, targets);
    path.push({ ...shot.position });
    if (!done) continue;
    const reach = HURT_RADIUS + shotNumbers(state, from, kind).radius;
    const hits = targets.find(target => target.id >= 0 && distance(target.position, shot.position) < reach)?.id;
    return { position: { ...shot.position }, ticks, hits, path };
  }
  return { position: { ...shot.position }, ticks: longest, path };
}

/** The longest life the shot could get from any of the known areas and spell phases. */
function shotLife(round: Round, position: Vec2, kind: Shot['kind'], life: number): number {
  const { spell, tick, areas } = round;
  if (kind === 'boomerang' || !areas.length && (!spell || tick >= spell.until)) return life;
  const ticks = [tick];
  if (spell && tick < spell.from) ticks.push(spell.from);
  if (spell && tick < spell.until) ticks.push(spell.until);
  const sample = { ...round };
  for (const tick of ticks) {
    sample.tick = tick;
    sample.areas = [];
    life = Math.max(life, physicsAt(sample, position)[kind].life);
    // Sample one area at a time in case a shorter-lived one covers its centre.
    for (const area of areas) {
      sample.areas = [area];
      life = Math.max(life, physicsAt(sample, area)[kind].life);
    }
  }
  return life;
}

function spellChangesWithin({ spell, tick }: Round, ticks: number): boolean {
  const end = tick + ticks;
  return !!spell && (tick < spell.from && spell.from < end || tick < spell.until && spell.until < end);
}

/** Aim that lands a shot on a spot, allowing for its drop. Undefined when out of reach. `charge` is how far a spear is wound up. */
export function aimAt(round: Round, from: Vec2, to: Vec2, kind: Shot['kind'] = 'grenade', charge = 0): Vec2 | undefined {
  const { gravity, life, speed: usual } = shotNumbers(round, from, kind);
  const speed = kind === 'spear' ? paceOf(physicsAt(round, from).spear, charge) : usual;
  const arc = (start: Vec2, gravity: number) => kind !== 'boomerang' && Math.abs(gravity) < 1e-6
    ? normalizeOrZero({ x: to.x - start.x, y: to.y - start.y }) : arcTo(start, to, speed, gravity);
  let aim = arc(from, gravity);
  const muzzle = isFired(kind) ? MUZZLE : 0;
  // It starts dropping at the muzzle, and where that is depends on the aim. Two rounds are plenty.
  if (muzzle && distance(from, to) >= MUZZLE * 2) {
    for (let i = 0; i < 2 && aim; i++) aim = arc(add(from, scale(aim, muzzle)), gravity);
  }
  if (kind === 'boomerang' || !round.areas.length && !spellChangesWithin(round, Math.min(life, FORECAST_TICKS))) return aim;
  const horizon = Math.min(shotLife(round, from, kind, life), FORECAST_TICKS);
  const sample = { ...round };
  const gravityAt = (spot: Vec2, ticks: number) => {
    sample.tick = round.tick + ticks;
    return physicsAt(sample, spot)[kind].gravity;
  };
  aim ??= arc(from, gravityAt(to, 0)) ?? arc(from, gravityAt(to, horizon - 1));
  // Try the arc, then aim again with the amount of drop it actually had.
  for (let i = 0; i < 3 && aim; i++) {
    const start = add(from, scale(aim, muzzle));
    const velocity = scale(aim, speed);
    const time = (to.x - start.x) / velocity.x;
    if (!(time > 0 && time <= horizon * DT)) break;
    const { y } = freeFall(start, velocity, time, (spot, ticks) => gravityAt(ticks === 0 ? from : spot, ticks));
    if (Math.abs(to.y - y) < 1) break;
    const average = 2 * (y - start.y - velocity.y * time) / (time * time);
    const next = arc(start, average);
    if (!next) break;
    aim = next;
  }
  return aim;
}

function arcTo(from: Vec2, to: Vec2, speed: number, gravity: number): Vec2 | undefined {
  const x = to.x - from.x;
  const y = to.y - from.y;
  // Solve for the flight time of the flatter arc.
  const b = speed * speed + gravity * y;
  const root = b * b - gravity * gravity * (x * x + y * y);
  if (root < 0) return undefined;
  const time = Math.sqrt(Math.max(0, 2 * (b - Math.sqrt(root)))) / gravity;
  return time > 0 ? normalizeOrZero({ x: x / time, y: y / time - gravity * time / 2 }) : { x: 0, y: 1 };
}

export type HookTarget =
  | { kind: 'block'; block: Block; position: Vec2; distance: number }
  | { kind: 'player'; seat: Seat; position: Vec2; distance: number };

/** How often the volleyball crossed the net in this rally, as far as that makes it hotter. */
export const crossingsOf = (round: Round): number => Math.min(VOLLEY.heat.crossings, (round as Partial<State>).rally?.crossed ?? 0);

/** How hot this rally has made the volleyball, 0 to 1. */
export const rallyHeat = (round: Round): number => crossingsOf(round) / VOLLEY.heat.crossings;

/** How much faster than at the serve the volleyball flies. That never changes in the air, or its arc would bend. */
export const rallyPace = (round: Round): number => (round as Partial<State>).rally?.pace ?? 1;

/** What a hook thrown now would catch, with everyone standing still. */
export function hookTarget(round: Round, seat: Seat, aim: Vec2): HookTarget | undefined {
  const { position } = round.players[seat];
  const { hookLaunchOffset, hookLength } = physicsAt(round, position).move;
  const direction = normalizeOrZero(aim);
  const from = add(position, scale(direction, hookLaunchOffset));
  const to = add(position, scale(direction, hookLength));
  const wall = terrainOf(round).hooks.castSegment(from, to);
  const path = thrown(terrainOf(round), position, direction, hookLaunchOffset, wall?.point ?? to);
  let first = Infinity;
  let caught: Seat | undefined;
  if (round.rules.hook) {
    for (const rival of round.players as State['players']) {
      if (rival.seat === seat || mates(round, seat, rival.seat) || rival.out || rival.caught || rival.immuneUntil > round.tick) continue;
      const away = distance(path.from, rival.position);
      if (away < first && hookPasses(path, rival.position, HOOK_GRAB_RADIUS)) [caught, first] = [rival.seat, away];
    }
  }
  if (caught !== undefined) {
    const target = round.players[caught].position;
    return { kind: 'player', seat: caught, position: { ...target }, distance: distance(position, target) };
  }
  const block = wall && blockAt(round, wall.point);
  return block && { kind: 'block', block, position: wall.point, distance: distance(position, wall.point) };
}

/** Where a body ends up if it stops steering, ignoring walls. */
export function coast(round: Round, { position, velocity }: { position: Vec2; velocity: Vec2 }, ticks: number, lead = 1): Vec2 {
  // An easy bot can misjudge the lead enough to aim behind the target.
  const time = ticks * DT * lead;
  const horizon = Math.min(time, FORECAST_TICKS * DT);
  if (horizon > 0 && (round.areas.length || spellChangesWithin(round, horizon / DT))) {
    const sample = { ...round };
    return freeFall(position, velocity, horizon, (spot, ticks) => {
      sample.tick = round.tick + ticks;
      return physicsAt(sample, spot).move.gravity;
    });
  }
  // Constant gravity needs no loop. Keep long, deliberately inaccurate leads intact.
  if (!Number.isFinite(time)) return { ...position };
  return { x: position.x + velocity.x * time, y: position.y + velocity.y * time + physicsAt(round, position).move.gravity * time * time / 2 };
}

/** A forecast without walls. Sample each tick for a spell transition or a physics area's edge. */
function freeFall(position: Vec2, velocity: Vec2, time: number, gravityAt: (spot: Vec2, ticks: number) => number): Vec2 {
  const spot = { ...position };
  let speedY = velocity.y;
  for (let tick = 0; tick * DT < time; tick++) {
    const dt = Math.min(DT, time - tick * DT);
    const gravity = gravityAt(spot, tick);
    spot.x += velocity.x * dt;
    spot.y += (speedY + gravity * dt / 2) * dt;
    speedY += gravity * dt;
  }
  return spot;
}

/** This player's own orb, the oldest if there are more: one that was sent back belongs to whoever did that. */
export const orbOf = (round: Round, seat: Seat): Shot | undefined => round.shots.find(({ kind, owner }) => kind === 'yank' && owner === seat);

/** Out for good, and not just for a moment. */
export const isGone = ({ out }: Pick<Player, 'out'>): boolean => !!out && out.back === undefined;
