import {
  add, applyImpulse, clamp, distance, dot, length, movingCircleContact, nearestOn, normalizeOrZero, scale, stepBallistic, sub, type BallisticImpact, type Vec2,
} from '@hookblast/physics';
import { explode, hit, influence, untouchable } from './combat';
import { pushBall } from './events';
import { effectOf } from './mods';
import { stagger } from './motion';
import { physicsAt } from './physics';
import { canHurt } from './rules';
import { outOfHalf } from './sides';
import { alive, emit, random, type Body, type State } from './state';
import { blockAt, damageBlocks, free, isWeak, supportOf, terrainOf, tilesNear } from './terrain';
import { BODY_HALF, BODY_RADIUS, BOOMERANG, CURVE, DEFLECT_SPEED, DT, OFFSTAGE, ORBIT, PARRY, POWERS, SLASH, SWAT } from './tuning';
import { type Player, type Round, type Seat, type Shot, type Trick } from './types';
import { applyKick, arm, equip } from './weapons';

/** A boomerang out there, with what only the simulation needs to know. Its owner never changes: whoever steals one gets it in hand. */
export interface Disc extends Shot {
  /** The age it turns back at. On its way back or on the floor, the age that began. While circling, the age it is caught at. */
  turnAt: number;
  /** Walls hit since it was thrown, called or began to turn back. */
  bounces: number;
  /** By seat: when it last hit somebody. */
  struck: number[];
  /** When it last touched the ball. */
  ballAt?: number;
  /** Its owner called it, so it is pulled harder. */
  called?: boolean;
  /** On its way back, and past the point where it turned round. Until then it only slows down: nobody can catch it yet, and walls count. */
  homing?: boolean;
  /** It bounced off something, bumpers too, since it was thrown. */
  banked?: boolean;
  /** Radians its own curve has turned it so far. */
  swerved?: number;
  /** Where in the fan of a triple it flies: it steers this far beside the aim. */
  fan?: number;
  /** Parried back at its owner, and still dangerous to them. */
  hunting?: boolean;
  /** Circling: where on the circle, and how far out. The sign of `spin` is the way round. */
  angle?: number;
  radius?: number;
  spin?: number;
  /** A bomb that goes off this tick. */
  lit?: boolean;
}

/** Everything a player has out there, the extra ones of a triple too. */
export const mine = (round: Round, seat: Seat): Disc[] => discsOf(round).filter(({ owner }) => owner === seat);

const discsOf = (round: Round): Disc[] => round.shots.filter(({ kind }) => kind === 'boomerang') as Disc[];

/** This player's boomerang that is out there, the first one if there are more. */
export const discOf = (round: Round, seat: Seat): Disc | undefined => mine(round, seat).find(({ extra }) => !extra);

/** Whoever it would come back to. Nobody once they are out, or hold something else by now. */
function ownerOf(round: State, { owner }: Disc): Body | undefined {
  const player = round.players[owner];
  return player.out || player.caught || player.weapon !== 'boomerang' ? undefined : player;
}

/** Whoever it cuts for: the last one who parried it, else its owner. */
export const cutterOf = ({ sentBy, owner }: Shot): Seat => sentBy ?? owner;

/**
 * Whether it can hurt this player. One that was parried hurts its own owner too, but only until it has passed
 * them, hit a wall, been knocked away or parried again, or turned back. From then on it is safe to catch.
 */
export function harms(round: Round, disc: Shot, seat: Seat): boolean {
  const { resting, owner, hunting } = disc as Disc;
  return !resting && (seat !== owner || !!hunting) && canHurt(round, cutterOf(disc), seat);
}

const giant = ({ mod }: Pick<Shot, 'mod'>): boolean => effectOf(mod) === 'giant';
const bomb = ({ mod }: Shot): boolean => effectOf(mod) === 'bomb';
/** How far from its middle it cuts. */
export const reachOf = (disc: Shot): number => BOOMERANG.reach * (giant(disc) ? POWERS.size : 1);
const bodyOf = (disc: Shot): number => BOOMERANG.radius * (giant(disc) ? POWERS.size : 1);
const between = (slow: number, fast: number, charge: number): number => slow + (fast - slow) * charge;
const angleBetween = (a: Vec2, b: Vec2): number => Math.atan2(a.x * b.y - a.y * b.x, dot(a, b));
const turned = ({ x, y }: Vec2, angle: number): Vec2 =>
  ({ x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) });

// ---- In the hand

/** Remember how the aim turns, for curveballs. */
export function noteTurn(player: Body, before: Vec2): void {
  if (player.weapon !== 'boomerang' || player.out) return;
  const turn = clamp(angleBetween(before, player.aim), -CURVE.snap, CURVE.snap);
  player.turns = [...(player.turns ?? []).slice(1 - CURVE.window), turn];
}

/** The curve a throw would get now, −1 to 1. */
export function curveOf({ turns = [] }: Pick<Body, 'turns'>): number {
  const turn = turns.reduce((sum, one) => sum + one, 0);
  return Math.sign(turn) * clamp((Math.abs(turn) - CURVE.still) / (CURVE.full - CURVE.still), 0, 1);
}

/** Hand out a new one to whoever has none left anywhere, once they have waited for it. */
export function keepHand(round: State, player: Body): void {
  if (player.weapon !== 'boomerang' || player.out) {
    if (player.hand !== undefined) player.hand = undefined;
  } else if (!player.hand) player.hand = !player.cooldown && !discOf(round, player.seat) ? 1 : 0;
}

/** Their last one is gone: the next one takes a while, and a crate weapon without throws is used up. */
function bereft(round: State, owner: Body): void {
  if (owner.hand || discOf(round, owner.seat)) return;
  owner.cooldown = owner.reload = Math.round((owner.ammo === Infinity ? BOOMERANG.fresh : BOOMERANG.reload) * (owner.mod === 'quick' ? 0.65 : 1));
  if (owner.ammo <= 0) arm(round, owner);
}

/** One more in hand. `clean` gives the throw back too. */
function receive(round: State, player: Body, clean: boolean): void {
  // Winding up takes long enough. A cooldown means an empty hand.
  if (!player.hand) player.cooldown = 0;
  if (clean) player.ammo += 1;
  player.hand = Math.min((player.hand ?? 0) + 1, player.ammo);
  if (player.ammo <= 0) arm(round, player);
}

/**
 * Ticks until it has to begin to turn back, to get as far as `range` ticks at this speed. A giant is slower and turns slower,
 * so that takes it just as long. A bomb never turns: it goes off there.
 */
const turnsAfter = (range: number, speed: number, disc?: Disc): number =>
  Math.max(1, Math.round(disc && bomb(disc) ? range : range - speed / BOOMERANG.turn / 2 / DT));

/** Send one on its way from its owner's hand. */
function launch(disc: Disc, { position, aim }: Body, charge: number, curve: number): void {
  const slower = giant(disc) ? POWERS.slower : 1;
  Object.assign(disc, {
    position: { ...position }, velocity: scale(turned(aim, disc.fan ?? 0), between(BOOMERANG.slow, BOOMERANG.fast, charge) * slower),
    age: 0, charge, curve: curve || undefined, turnAt: turnsAfter(between(BOOMERANG.near, BOOMERANG.far, charge), between(BOOMERANG.slow, BOOMERANG.fast, charge), disc),
    bounces: 0, banked: undefined, swerved: undefined, returning: undefined, homing: undefined, called: undefined,
  });
}

export function throwDisc(round: State, player: Body): void {
  const { seat, charge = 0, mod } = player;
  const curve = curveOf(player);
  for (const side of effectOf(mod) === 'triple' ? [0, -1, 1] : [0]) {
    const disc = {
      id: round.nextId++, kind: 'boomerang', owner: seat, struck: [],
      ...(mod && { mod }), ...(side && { extra: true, fan: side * POWERS.fan }),
    } as unknown as Disc;
    launch(disc, player, charge, curve);
    round.shots.push(disc);
  }
  player.hand = Math.max(0, (player.hand ?? 1) - 1);
  if (player.hand) player.cooldown = player.reload = Math.round(BOOMERANG.next * (player.mod === 'quick' ? 0.65 : 1));
}

export function slash(round: State, player: Body): void {
  const aim = { ...player.aim };
  player.charge = undefined;
  player.safeUntil = undefined;
  player.slashAt = round.tick;
  player.swing = { aim, struck: [] };
  player.cooldown = player.reload = SLASH.lead + SLASH.ticks + Math.round(SLASH.rest * (player.mod === 'quick' ? 0.65 : 1));
  emit(round, { type: 'slash', seat: player.seat, position: { ...player.position }, aim: { ...aim } });
  applyKick(round, player, 'boomerang', aim, player.mod);
}

/** Whether a swing this way covers a spot, with nothing solid in between. `size` is how big the thing there is. */
export function inSwing(round: Round, from: Vec2, aim: Vec2, spot: Vec2, size = BODY_RADIUS, halfAngle = SLASH.arc): boolean {
  const offset = sub(spot, from);
  const away = length(offset);
  if (away > SLASH.reach + size) return false;
  const facing = away < BODY_RADIUS * 2 || dot(normalizeOrZero(offset), aim) >= Math.cos(Math.min(Math.PI, halfAngle + Math.atan2(size, away)));
  return facing && !terrainOf(round).bodies.castSegment(from, spot);
}

/** Ticks since their swing began, or undefined when there is none. */
const swingAge = (round: Round, { slashAt = -Infinity }: Player): number | undefined => {
  const age = round.tick - slashAt;
  return age < SLASH.lead + SLASH.ticks ? age : undefined;
};
const cuts = (round: Round, player: Player): boolean => (swingAge(round, player) ?? -1) >= SLASH.lead;

// ---- Out there

/**
 * Pull it back to its owner, from the air or the floor, or faster if it is coming by itself. False when it was called
 * already, is as good as there, or is not theirs to call right now.
 */
export function recall(round: State, disc: Disc): boolean {
  if (disc.called || disc.orbiting || disc.hunting || bomb(disc)) return false;
  if (disc.homing && distance(round.players[disc.owner].position, disc.position) < ORBIT.enter) return false;
  if (!disc.returning) turnBack(disc);
  disc.called = true;
  if (!disc.extra) emit(round, { type: 'boomerang', seat: disc.owner, action: 'recall', position: { ...disc.position } });
  return true;
}

function turnBack(disc: Disc): void {
  Object.assign(disc, {
    returning: true, resting: undefined, stray: undefined, orbiting: undefined, hunting: undefined, curve: undefined,
    turnAt: disc.age, bounces: 0,
  });
}

/** This player's bombs that a press sets off. One that was parried isn't theirs any more. */
export const flyingBombs = (round: Round, seat: Seat): Disc[] =>
  mine(round, seat).filter(disc => bomb(disc) && !disc.resting && disc.sentBy === undefined);

export function detonate(disc: Disc): void {
  disc.lit = true;
}

/** Knock it off its way. After a moment it turns back by itself, so this blocks a throw but takes nothing from its owner. */
export function batAway(disc: Disc, direction: Vec2, speed = DEFLECT_SPEED): void {
  if (disc.resting) return;
  disc.velocity = scale(direction, speed);
  disc.returning = disc.homing = disc.called = disc.orbiting = disc.hunting = disc.curve = undefined;
  disc.turnAt = disc.age + turnsAfter(BOOMERANG.knocked, speed, disc);
}

export function stepBoomerangs(round: State): void {
  for (const player of round.players) if (player.swing && swingAge(round, player) === undefined) player.swing = undefined;
  const discs = discsOf(round);
  if (!discs.length && !round.players.some(({ swing }) => swing)) return;
  const starts = discs.map(({ position }) => ({ ...position }));
  for (const disc of discs) {
    disc.age += 1;
    if (disc.resting) lie(round, disc);
    else if (disc.orbiting) circle(round, disc);
    else fly(round, disc);
  }
  // Blocks and parries come before hits, and all hits before any catch, so the order they were thrown in doesn't matter.
  crossBlades(round);
  slashTiles(round);
  parry(round, discs, starts);
  clash(round, discs, starts);
  discs.forEach((disc, i) => { strike(round, disc, starts[i]); strikeBall(round, disc, starts[i]); });
  slashRivals(round);
  slashBall(round);
  for (const disc of discs) if (disc.lit) blow(round, disc);
  for (const disc of discs) {
    if (disc.hunting && dot(disc.velocity, sub(round.players[disc.owner].position, disc.position)) <= 0) disc.hunting = undefined;
    // One that hit stays for that tick, so everybody can see what did it.
    if (!disc.struck.includes(round.tick)) finish(round, disc);
  }
}

function fly(round: State, disc: Disc): void {
  const owner = ownerOf(round, disc);
  if (owner && disc.returning) {
    if (!comeBack(round, disc, owner)) return drop(round, disc);
    // Something keeps it from ever getting there.
    if (disc.age - disc.turnAt > BOOMERANG.patience) return drop(round, disc);
  } else if (disc.age >= disc.turnAt && bomb(disc)) detonate(disc);
  else if (owner) {
    if (disc.age >= disc.turnAt) turnBack(disc);
    // Nobody steers one that was parried.
    disc.velocity = bend(disc, disc.sentBy === undefined ? turned(owner.aim, disc.fan ?? 0) : undefined);
  }

  // Like any shot, it has to get out of a weight it was thrown inside of.
  const inside = disc.age < 6 && round.pendulums.length && blockAt(round, disc.position, 'weight');
  const body = { position: disc.position, velocity: disc.velocity, age: 0, lifetime: Infinity };
  const { impact } = stepBallistic(body, terrainOf(round)[inside ? 'bodies' : 'shots'], { gravity: 0, maxVelocity: physicsAt(round, disc.position).move.maxVelocity }, DT);
  disc.position = body.position;
  if (impact) meetWall(round, disc, impact);
}

/**
 * The same steady pull all the way: it slows down, turns round and speeds up towards its owner. False when it turned round by
 * itself and something solid is in between.
 */
function comeBack(round: State, disc: Disc, owner: Body): boolean {
  const way = normalizeOrZero(sub(owner.position, disc.position));
  const slower = giant(disc) ? POWERS.slower : 1;
  const change = sub(scale(way, (disc.called ? BOOMERANG.called : BOOMERANG.back) * slower), disc.velocity);
  const most = (disc.called || disc.homing ? BOOMERANG.pull : BOOMERANG.turn) * slower * DT;
  disc.velocity = add(disc.velocity, scale(change, Math.min(1, most / (length(change) || 1))));
  if (disc.homing || dot(disc.velocity, way) <= 0) return true;
  disc.homing = true;
  return !!disc.called || !terrainOf(round).bodies.castSegment(disc.position, owner.position);
}

/** Turn a little towards where the owner aims: round a corner, but never after anyone. A curve turns more, by itself, and leaves less to steer. */
function bend(disc: Pick<Disc, 'velocity' | 'curve' | 'age' | 'turnAt' | 'swerved'>, aim?: Vec2): Vec2 {
  const { velocity, curve = 0, age, turnAt } = disc;
  const own = curve * CURVE.spin * clamp(1 - age / (turnAt * CURVE.lasts), 0, 1) * DT;
  if (own) disc.swerved = (disc.swerved ?? 0) + own;
  const off = aim ? angleBetween(velocity, aim) : 0;
  return turned(velocity, own + Math.sign(off) * Math.min(Math.abs(off), BOOMERANG.bend * (1 - Math.abs(curve)) * DT));
}

/** Where a throw with this wind-up and curve would go until it begins to turn back or meets a wall, with a steady aim. For bots. */
export function traceThrow(round: Round, seat: Seat, aim: Vec2, charge = 1, curve = 0): Vec2[] {
  const speed = between(BOOMERANG.slow, BOOMERANG.fast, charge);
  const disc = { turnAt: turnsAfter(between(BOOMERANG.near, BOOMERANG.far, charge), speed), age: 0, curve, velocity: scale(aim, speed) };
  const path = [{ ...round.players[seat].position }];
  while (++disc.age < disc.turnAt) {
    disc.velocity = bend(disc, aim);
    const from = path.at(-1)!;
    const to = add(from, scale(disc.velocity, DT));
    const wall = terrainOf(round).shots.castSegment(from, to);
    path.push(wall?.point ?? to);
    if (wall) break;
  }
  return path;
}

function meetWall(round: State, disc: Disc, { position, normal }: BallisticImpact): void {
  const speed = length(disc.velocity);
  /** 1 is head-on. */
  const into = speed ? -dot(disc.velocity, normal) / speed : 0;
  const bumper = blockAt(round, position, 'bumper');
  const graze = into < BOOMERANG.graze;
  const off = add(disc.position, scale(normal, 1.5));
  const owner = disc.homing && ownerOf(round, disc);
  const home = owner && (normal.x || normal.y) && !terrainOf(round).bodies.castSegment(off, owner.position);
  const tile = bumper || graze || home ? undefined : blockAt(round, position, 'brittle');
  // Every cut costs speed, so it goes through a thin wall but not through a hill.
  if (tile && (giant(disc) || isWeak(tile) && speed > BOOMERANG.blunt)) {
    const near = tilesNear(round, position, BOOMERANG.cut * (giant(disc) ? POWERS.size : 1));
    // A giant doesn't care how tough they are.
    if (giant(disc)) for (const block of near) block.cracked ||= block.tough;
    damageBlocks(round, near.filter(isWeak), position, cutterOf(disc));
    disc.velocity = scale(disc.velocity, BOOMERANG.keen);
    return;
  }
  disc.position = off;
  const away = sub(disc.velocity, scale(normal, 2 * dot(disc.velocity, normal)));
  if (bumper) {
    disc.velocity = scale(normalizeOrZero(away), Math.min(BOOMERANG.fast * 1.2, Math.max(speed * 1.15, BOOMERANG.slow)));
    disc.banked = true;
    disc.hunting = disc.curve = undefined;
    emit(round, { type: 'bounce', block: bumper.id, position: { ...position }, strength: length(disc.velocity) });
    return;
  }
  if (home) {
    // On its way home, with nothing in between: it slides along instead of tripping over the floor at its owner's feet.
    disc.velocity = add(disc.velocity, scale(normal, into * speed));
    return;
  }
  if (bomb(disc) && !graze) return detonate(disc);
  if (tile) damageBlocks(round, [tile], position, cutterOf(disc));
  disc.velocity = scale(away, graze ? 1 : 0.75);
  // Skimming along a floor is not a bounce.
  if (graze && (normal.x || normal.y)) return;
  disc.bounces += 1;
  disc.banked = true;
  disc.hunting = disc.curve = undefined;
  // Tiles give a little: straight at them it bounces back instead of dropping.
  const maxBounces = BOOMERANG.bounces + (effectOf(disc.mod) === 'bounce' ? 2 : 0);
  if (into > BOOMERANG.headOn && !tile || disc.bounces > maxBounces || !normal.x && !normal.y) drop(round, disc);
  else emit(round, { type: 'boomerang', seat: disc.owner, action: 'bounce', position: { ...position } });
}

/** Out of spin: from here on it only falls, and hurts nobody. */
function drop(round: State, disc: Disc): void {
  Object.assign(disc, {
    resting: true, returning: undefined, homing: undefined, called: undefined, orbiting: undefined, hunting: undefined, sentBy: undefined, curve: undefined,
    mod: effectOf(disc.mod) === 'freeze' ? disc.mod : undefined,
    turnAt: disc.age, velocity: scale(disc.velocity, 0.2),
  });
  if (!disc.extra) emit(round, { type: 'boomerang', seat: disc.owner, action: 'drop', position: { ...disc.position } });
}

/** Fall, lie still, and ride along on whatever moves. After a while anybody may have it. */
function lie(round: State, disc: Disc): void {
  const terrain = terrainOf(round);
  free(terrain, disc);
  const carrier = supportOf(round, disc.position)?.velocity;
  const { gravity, maxFallSpeed } = physicsAt(round, disc.position).move;
  const fall = { x: carrier?.x ?? disc.velocity.x, y: Math.min(maxFallSpeed, disc.velocity.y + gravity * DT) };
  const moved = terrain.moveBox(disc.position, fall, BODY_HALF, DT);
  disc.position = moved.position;
  disc.velocity = moved.grounded ? { x: 0, y: 0 } : moved.velocity;
  if (disc.stray || disc.age - disc.turnAt < BOOMERANG.stray) return;
  disc.stray = true;
  emit(round, { type: 'boomerang', seat: disc.owner, action: 'stray', position: { ...disc.position } });
}

/** Whoever holds the button while theirs comes near makes it circle them, unless that finger is winding up another one. */
function holdsOff(round: State, { trigger, hand, position }: Body, disc: Disc): boolean {
  return !!disc.homing && !disc.extra && !round.over && (trigger === 'spent' || trigger === 'down' && !hand)
    && distance(position, disc.position) < ORBIT.enter && !terrainOf(round).bodies.castSegment(position, disc.position);
}

function startCircle(round: State, disc: Disc, owner: Body): void {
  const offset = sub(disc.position, owner.position);
  owner.trigger = 'spent';
  Object.assign(disc, {
    returning: undefined, homing: undefined, called: undefined, orbiting: true, turnAt: disc.age + ORBIT.ticks, bounces: 0, banked: undefined,
    angle: Math.atan2(offset.y, offset.x), radius: length(offset), spin: offset.x * disc.velocity.y - offset.y * disc.velocity.x < 0 ? -1 : 1,
  });
  emit(round, { type: 'boomerang', seat: disc.owner, action: 'orbit', position: { ...disc.position } });
}

/** Round and round its owner, wherever they go. Walls push it in, and letting go flings it. */
function circle(round: State, disc: Disc): void {
  const owner = ownerOf(round, disc);
  // Somebody who starts over from their spot leaves it behind.
  if (!owner || round.over || distance(owner.position, disc.position) > ORBIT.radius * 2 + physicsAt(round, owner.position).move.maxVelocity * DT) {
    turnBack(disc);
    disc.homing = true;
    return;
  }
  if (owner.trigger === 'up') {
    // Just a tap to call it: they only want it back.
    if (round.tick - owner.woundAt! <= SLASH.tap) {
      disc.turnAt = disc.age;
      return;
    }
    launch(disc, owner, 1, curveOf(owner));
    disc.orbiting = undefined;
    emit(round, { type: 'boomerang', seat: disc.owner, action: 'fling', position: { ...disc.position } });
    return fly(round, disc);
  }
  disc.angle! += disc.spin! * ORBIT.speed * DT;
  const way = { x: Math.cos(disc.angle!), y: Math.sin(disc.angle!) };
  const wide = disc.radius! + clamp(ORBIT.radius - disc.radius!, -ORBIT.widen, ORBIT.widen);
  const wall = terrainOf(round).bodies.castSegment(owner.position, add(owner.position, scale(way, wide + 2)));
  disc.radius = wall ? Math.max(0, Math.min(wide, wall.distance - 2)) : wide;
  disc.position = add(owner.position, scale(way, disc.radius));
  disc.velocity = scale({ x: -way.y, y: way.x }, disc.spin! * ORBIT.speed * ORBIT.radius);
}

// ---- Blocks

/** Two who swing at each other in the same moment only push each other away. */
function crossBlades(round: State): void {
  const swinging = alive(round).filter(({ swing }) => swing);
  const pairs = swinging.flatMap((a, i) => swinging.slice(i + 1).filter(b =>
    canHurt(round, a.seat, b.seat) && inSwing(round, a.position, a.swing!.aim, b.position) && inSwing(round, b.position, b.swing!.aim, a.position))
    .map(b => [a, b] as const));
  for (const [a, b] of pairs) {
    const offset = sub(a.position, b.position);
    const apart = length(offset) ? normalizeOrZero(offset) : { x: -a.swing!.aim.x, y: -a.swing!.aim.y };
    const middle = add(b.position, scale(offset, 0.5));
    for (const [player, other, way] of [[a, b, 1], [b, a, -1]] as const) {
      applyImpulse(player, { x: apart.x * way * SLASH.apart, y: apart.y * way * SLASH.apart - SLASH.apart * 0.3 });
      stagger(player, SLASH.apart);
      influence(round, player, other.seat, 'blast', SLASH.apart);
      emit(round, { type: 'boomerang', seat: player.seat, action: 'clash', position: { ...middle } });
    }
  }
  for (const pair of pairs) for (const player of pair) player.swing = undefined;
}

/** A swing sends a rival's boomerang back at whoever it cut for. One that circles its owner is only knocked away. */
function parry(round: State, discs: readonly Disc[], starts: readonly Vec2[]): void {
  const swinging = alive(round).filter(({ swing }) => swing);
  if (!swinging.length) return;
  discs.forEach((disc, i) => {
    if (disc.lit) return;
    const from = starts[i];
    const [first] = swinging.flatMap(player => {
      if (!harms(round, disc, player.seat)) return [];
      const still = { start: player.position, end: player.position };
      const contact = movingCircleContact({ start: from, end: disc.position }, still, SLASH.reach + bodyOf(disc));
      if (contact === undefined) return [];
      const spot = add(from, scale(sub(disc.position, from), contact));
      return inSwing(round, player.position, player.swing!.aim, spot, bodyOf(disc) + 1, PARRY.halfAngle) ? [{ player, contact, spot }] : [];
    }).sort((a, b) => a.contact - b.contact || distance(a.player.position, a.spot) - distance(b.player.position, b.spot));
    if (!first) return;
    const { player, spot } = first;
    disc.position = spot;
    if (disc.orbiting) {
      batAway(disc, normalizeOrZero(sub(spot, player.position)), BOOMERANG.slow);
      emit(round, { type: 'boomerang', seat: disc.owner, action: 'clash', position: { ...spot } });
      return;
    }
    const thrower = round.players[cutterOf(disc)];
    const speed = clamp(length(disc.velocity) * PARRY.faster, PARRY.least, PARRY.most);
    const way = thrower.out || thrower.caught ? player.swing!.aim : normalizeOrZero(sub(thrower.position, spot));
    Object.assign(disc, {
      velocity: scale(way, speed),
      sentBy: player.seat, hunting: thrower.seat === disc.owner || undefined, returning: undefined, homing: undefined, called: undefined, curve: undefined, lit: undefined,
      turnAt: disc.age + turnsAfter(PARRY.flight, speed, disc), bounces: 0, banked: undefined, swerved: undefined, struck: [], ballAt: undefined,
    });
    player.cooldown = Math.min(player.cooldown, PARRY.rest);
    emit(round, { type: 'boomerang', seat: player.seat, action: 'parry', position: { ...spot } });
  });
}

/** Two that meet knock each other away: a good throw is a block. */
function clash(round: State, discs: readonly Disc[], starts: readonly Vec2[]): void {
  discs.forEach((a, i) => discs.slice(i + 1).forEach((b, j) => {
    if (a.resting || b.resting || cutterOf(a) === cutterOf(b)) return;
    const [from, against] = [starts[i], starts[i + 1 + j]];
    const contact = movingCircleContact({ start: from, end: a.position }, { start: against, end: b.position }, bodyOf(a) + bodyOf(b) + 8);
    if (contact === undefined) return;
    a.position = add(from, scale(sub(a.position, from), contact));
    b.position = add(against, scale(sub(b.position, against), contact));
    const apart = normalizeOrZero(sub(a.position, b.position));
    for (const [disc, way] of [[a, 1], [b, -1]] as const) {
      batAway(disc, scale(apart, way), BOOMERANG.slow);
      emit(round, { type: 'boomerang', seat: disc.owner, action: 'clash', position: { ...disc.position } });
    }
  }));
}

// ---- Hits

function trickOf({ sentBy, orbiting, homing, banked, swerved = 0 }: Disc): Trick | undefined {
  if (sentBy !== undefined) return 'parry';
  if (orbiting) return 'orbit';
  if (homing) return 'back';
  if (banked) return 'bank';
  return Math.abs(swerved) >= CURVE.shows ? 'curve' : undefined;
}

function strike(round: State, disc: Disc, from: Vec2): void {
  if (disc.resting) return;
  const by = cutterOf(disc);
  for (const rival of alive(round)) {
    const { seat, position } = rival;
    if (!harms(round, disc, seat) || round.tick - (disc.struck[seat] ?? -Infinity) < BOOMERANG.again || untouchable(round, rival)) continue;
    const nearest = nearestOn(from, disc.position, position);
    // Anywhere along its way this tick counts, also for somebody who ran into it from behind. Walls still cover.
    if (distance(nearest, position) > reachOf(disc) + BODY_RADIUS || terrainOf(round).bodies.castSegment(nearest, position)) continue;
    if (bomb(disc)) {
      disc.position = { ...nearest };
      return detonate(disc);
    }
    disc.struck[seat] = round.tick;
    // One that circles throws them outwards.
    const middle = disc.orbiting ? round.players[disc.owner].position : disc.position;
    const direction = normalizeOrZero(!disc.orbiting && length(disc.velocity) > 1 ? disc.velocity : sub(position, middle));
    hit(round, rival, by, 'boomerang', direction, between(1, 1.8, disc.charge!) * (disc.homing ? 1.5 : 1), { trick: trickOf(disc), mod: disc.mod });
  }
}

/** It takes the ball along and flies on. Once per pass: while they stay together, that is one touch. */
function strikeBall(round: State, disc: Disc, from: Vec2): void {
  const { ball } = round;
  if (disc.resting || disc.lit || !ball || round.tick < ball.servedAt) return;
  const nearest = nearestOn(from, disc.position, ball.position);
  if (distance(nearest, ball.position) > reachOf(disc) + ball.radius || terrainOf(round).bodies.castSegment(nearest, ball.position)) return;
  if (bomb(disc)) {
    disc.position = { ...nearest };
    return detonate(disc);
  }
  const passing = round.tick - (disc.ballAt ?? -Infinity) < BOOMERANG.pass;
  disc.ballAt = round.tick;
  if (passing) return;
  // One that circles sends it outwards.
  const way = normalizeOrZero(!disc.orbiting && length(disc.velocity) > 1 ? disc.velocity : sub(ball.position, disc.orbiting ? round.players[disc.owner].position : disc.position));
  pushBall(round, { by: cutterOf(disc), weapon: 'boomerang', way: effectOf(disc.mod) === 'pull' ? scale(way, -1) : way, strength: between(...SWAT.throw, disc.charge!) });
}

/** A swing cuts the tile it is aimed at, just as a throw would. */
function slashTiles(round: State): void {
  for (const { seat, position, swing } of alive(round)) {
    if (!swing || swingAge(round, round.players[seat]) !== SLASH.lead) continue;
    const wall = terrainOf(round).bodies.castSegment(position, add(position, scale(swing.aim, SLASH.reach)));
    const tile = wall && -dot(swing.aim, wall.normal) >= BOOMERANG.graze && blockAt(round, wall.point, 'brittle');
    if (tile) damageBlocks(round, isWeak(tile) ? tilesNear(round, wall.point, BOOMERANG.cut).filter(isWeak) : [tile], wall.point, seat);
  }
}

function slashRivals(round: State): void {
  for (const player of alive(round)) {
    const { seat, position, swing } = player;
    if (!swing || !cuts(round, player)) continue;
    for (const rival of alive(round)) {
      if (!canHurt(round, seat, rival.seat) || swing.struck.includes(rival.seat) || untouchable(round, rival)
        || outOfHalf(round, rival.position.x, seat) || !inSwing(round, position, swing.aim, rival.position)) continue;
      swing.struck.push(rival.seat);
      hit(round, rival, seat, 'boomerang', normalizeOrZero(add(scale(swing.aim, 1.4), normalizeOrZero(sub(rival.position, position)))), SLASH.strength, { trick: 'slash', mod: player.mod });
      // From a crate, a slash that lands is one use. Swinging at nothing is free.
      player.ammo -= 1;
      player.hand = Math.min(player.hand!, player.ammo);
    }
    if (player.ammo <= 0) arm(round, player);
  }
}

function slashBall(round: State): void {
  const { ball } = round;
  if (!ball || round.tick < ball.servedAt) return;
  for (const player of alive(round)) {
    const { seat, position, swing } = player;
    if (!swing || swing.batted || !cuts(round, player) || !inSwing(round, position, swing.aim, ball.position, ball.radius)) continue;
    swing.batted = true;
    pushBall(round, { by: seat, weapon: 'boomerang', way: effectOf(player.mod) === 'pull' ? scale(swing.aim, -1) : swing.aim, strength: SWAT.slash });
    // One use, as for a rival.
    player.ammo -= 1;
    player.hand = Math.min(player.hand!, player.ammo);
    if (player.ammo <= 0) arm(round, player);
  }
}

/** The bomb goes off, and a normal boomerang drops out of it. */
function blow(round: State, disc: Disc): void {
  const { blast: radius, core, self, bite, strength } = POWERS;
  if (!round.over || round.rules.strike === 'throw') explode(round, disc.position, cutterOf(disc), 'boomerang', { radius, core, self, bite, strength, solid: true }, undefined, disc.mod);
  disc.lit = undefined;
  disc.velocity = { x: 0, y: 0 };
  drop(round, disc);
}

// ---- Back in a hand, or gone

/** Whether this player may pick it up, or hook it in: its owner, and once it is a stray anybody with a hand free. */
export function mayTake(round: State, player: Body, disc: Disc): boolean {
  if (disc.owner === player.seat) return player === ownerOf(round, disc);
  if (!disc.stray) return false;
  // Where the usual weapon never runs out, nobody keeps another one.
  if (player.weapon !== 'boomerang') return !round.rules.endless;
  return (player.hand ?? 0) + mine(round, player.seat).filter(({ extra }) => !extra).length < BOOMERANG.most;
}

/** See whether somebody has it, or it is gone. */
function finish(round: State, disc: Disc): void {
  const owner = ownerOf(round, disc);
  const remove = () => { round.shots = round.shots.filter(shot => shot !== disc); };
  if (owner && holdsOff(round, owner, disc)) return startCircle(round, disc, owner);
  if (owner && disc.orbiting && disc.age >= disc.turnAt) {
    remove();
    return caught(round, disc, owner);
  }
  const loose = disc.resting || disc.homing || disc.bounces > 0;
  const takers = loose && !(disc.extra && disc.resting) ? alive(round)
    .filter(player => distance(player.position, disc.position) <= BOOMERANG.catchRadius && mayTake(round, player, disc)) : [];
  if (takers.length) {
    const gap = ({ position }: Body) => distance(position, disc.position);
    const nearest = Math.min(...takers.map(gap));
    const first = takers.filter(player => gap(player) <= nearest + 1e-6);
    // Luck decides a dead heat, not the seat.
    const taker = first[first.length > 1 ? Math.floor(random(round) * first.length) : 0];
    remove();
    return taker === owner ? caught(round, disc, taker) : stolen(round, disc, taker);
  }
  const { x, y } = disc.position;
  const astray = !disc.orbiting && (y >= (round.water ?? Infinity) || x < -OFFSTAGE || x > round.size.width + OFFSTAGE) || outOfHalf(round, x, disc.owner);
  // Without an owner it still ends its flight, and then there is nowhere to go. Neither has an extra one that stopped.
  const ended = disc.resting || disc.homing || disc.age >= disc.turnAt + BOOMERANG.coast;
  if (!astray && !(disc.extra && disc.resting) && (owner || !ended)) return;
  remove();
  emit(round, { type: 'boomerang', seat: disc.owner, action: astray || !disc.extra ? 'lost' : 'drop', position: { x, y } });
  if (owner && !disc.extra) bereft(round, owner);
}

/** Back in the owner's hand. A clean catch gives the throw back too. */
function caught(round: State, disc: Disc, owner: Body): void {
  emit(round, { type: 'boomerang', seat: owner.seat, action: disc.resting ? 'pickup' : 'catch', position: { ...disc.position } });
  if (!disc.extra) receive(round, owner, !disc.resting);
}

function stolen(round: State, disc: Disc, thief: Body): void {
  emit(round, { type: 'boomerang', seat: thief.seat, action: 'steal', position: { ...disc.position } });
  if (thief.weapon === 'boomerang') receive(round, thief, true);
  else {
    equip(thief, 'boomerang');
    // One boomerang, one throw.
    thief.ammo = 1;
  }
  const owner = ownerOf(round, disc);
  if (owner) bereft(round, owner);
}

/** Picking up another weapon gives up whatever is still out there. */
export function forsake(round: State, seat: Seat): void {
  const discs = mine(round, seat);
  if (!discs.length) return;
  round.shots = round.shots.filter(shot => !discs.includes(shot as Disc));
  for (const { extra, position } of discs) if (!extra) emit(round, { type: 'boomerang', seat, action: 'lost', position: { ...position } });
}
