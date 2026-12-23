import {
  add, distance, dot, length, movingCircleContact, normalizeOrZero, scale, stepBallistic, sub, type BallisticImpact, type Vec2,
} from '@hookblast/physics';
import { hit } from './combat';
import { canHurt } from './rules';
import { outOfHalf } from './sides';
import { alive, emit, type Body, type State } from './state';
import { blockAt, blockDistance, damageBlocks, free, isWeak, supportOf, terrainOf } from './terrain';
import { BODY_RADIUS, BOOMERANG, DEFLECT_SPEED, DT, OFFSTAGE, TUNING } from './tuning';
import { WIDTH, type Round, type Seat, type Shot } from './types';
import { arm } from './weapons';

/** A thrown boomerang, with what only the simulation needs to know. It never changes hands. */
export interface Disc extends Shot {
  /** The age it turns back at, and once it is on its way, the age it did. */
  turnAt: number;
  /** Walls hit since it was thrown or called. */
  bounces: number;
  /** By seat: when it last hit somebody. */
  struck: number[];
}

const discsOf = (round: Round): Disc[] => round.shots.filter(({ kind }) => kind === 'boomerang') as Disc[];

/** This player's boomerang, unless it is in their hand. */
export const discOf = (round: Round, seat: Seat): Disc | undefined => discsOf(round).find(({ owner }) => owner === seat);

/** Whoever it would come back to. Nobody once they are out, or hold something else by now. */
function ownerOf(round: State, { owner }: Disc): Body | undefined {
  const player = round.players[owner];
  return player.out || player.caught || player.weapon !== 'boomerang' ? undefined : player;
}

const between = (slow: number, fast: number, charge: number): number => slow + (fast - slow) * charge;

export function throwDisc(round: State, { seat, position, aim, charge = 0 }: Body): void {
  const disc: Disc = {
    id: round.nextId++, kind: 'boomerang', owner: seat, position: { ...position }, velocity: scale(aim, between(BOOMERANG.slow, BOOMERANG.fast, charge)),
    age: 0, charge, turnAt: Math.round(between(BOOMERANG.near, BOOMERANG.far, charge)), bounces: 0, struck: [],
  };
  round.shots.push(disc);
}

/** Send it back to its owner, from the air or the floor. False when it is already coming. */
export function recall(round: State, disc: Disc): boolean {
  if (disc.returning) return false;
  turnBack(disc);
  emit(round, { type: 'boomerang', seat: disc.owner, action: 'recall', position: { ...disc.position } });
  return true;
}

function turnBack(disc: Disc): void {
  disc.returning = true;
  disc.resting = undefined;
  disc.turnAt = disc.age;
  disc.bounces = 0;
}

/** Knock it off its way. After a moment it turns back by itself, so this blocks a throw but takes nothing from its owner. */
export function batAway(disc: Disc, direction: Vec2, speed = DEFLECT_SPEED): void {
  if (disc.resting) return;
  disc.velocity = scale(direction, speed);
  disc.returning = undefined;
  disc.turnAt = disc.age + BOOMERANG.knocked;
}

export function stepBoomerangs(round: State): void {
  const discs = discsOf(round);
  if (!discs.length) return;
  const starts = discs.map(({ position }) => ({ ...position }));
  for (const disc of discs) {
    disc.age += 1;
    if (disc.resting) lie(round, disc);
    else fly(round, disc);
  }
  // Blocks come before hits, and all hits before any catch, so the order they were thrown in doesn't matter.
  clash(round, discs, starts);
  discs.forEach((disc, i) => strike(round, disc, starts[i]));
  // One that hit stays for that tick, so everybody can see what did it.
  const gone = discs.filter(disc => !disc.struck.includes(round.tick) && (taken(round, disc) || lost(round, disc)));
  if (gone.length) round.shots = round.shots.filter(shot => !gone.includes(shot as Disc));
}

function fly(round: State, disc: Disc): void {
  const owner = ownerOf(round, disc);
  if (owner && disc.returning) {
    const home = scale(normalizeOrZero(sub(owner.position, disc.position)), BOOMERANG.back);
    disc.velocity = add(disc.velocity, scale(sub(home, disc.velocity), BOOMERANG.pull));
    // Something keeps it from ever getting there.
    if (disc.age - disc.turnAt > BOOMERANG.patience) return drop(round, disc);
  } else if (owner) {
    if (disc.age >= disc.turnAt) {
      if (terrainOf(round).bodies.castSegment(disc.position, owner.position)) return drop(round, disc);
      turnBack(disc);
    }
    disc.velocity = bend(disc.velocity, owner.aim);
  }

  // Like any shot, it has to get out of a weight it was thrown inside of.
  const inside = disc.age < 6 && round.pendulums.length && blockAt(round, disc.position, 'weight');
  const body = { position: disc.position, velocity: disc.velocity, age: 0, lifetime: Infinity };
  const { impact } = stepBallistic(body, terrainOf(round)[inside ? 'bodies' : 'shots'], { gravity: 0, maxVelocity: TUNING.maxVelocity }, DT);
  disc.position = body.position;
  if (impact) meetWall(round, disc, impact);
}

/** Turn a little towards where the owner aims: round a corner, but never after anyone. */
function bend(velocity: Vec2, aim: Vec2): Vec2 {
  const off = Math.atan2(velocity.x * aim.y - velocity.y * aim.x, dot(velocity, aim));
  const turn = Math.sign(off) * Math.min(Math.abs(off), BOOMERANG.bend * DT);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return { x: velocity.x * cos - velocity.y * sin, y: velocity.x * sin + velocity.y * cos };
}

function meetWall(round: State, disc: Disc, { position, normal }: BallisticImpact): void {
  const speed = length(disc.velocity);
  /** 1 is head-on. */
  const into = speed ? -dot(disc.velocity, normal) / speed : 0;
  const bumper = blockAt(round, position, 'bumper');
  const graze = into < BOOMERANG.graze;
  // Every cut costs speed, so it goes through a thin wall but not through a hill.
  if (!bumper && !graze && !disc.returning && disc.charge! >= BOOMERANG.sharp && speed > BOOMERANG.fast * 0.8) {
    const weak = round.blocks.filter(block => block.kind === 'brittle' && !block.broken && isWeak(block) && blockDistance(block, position) < BOOMERANG.cut);
    if (weak.length) {
      damageBlocks(round, weak, position, disc.owner);
      disc.velocity = scale(disc.velocity, 0.92);
      return;
    }
  }
  const away = sub(disc.velocity, scale(normal, 2 * dot(disc.velocity, normal)));
  disc.position = add(disc.position, scale(normal, 1.5));
  if (bumper) {
    disc.velocity = scale(normalizeOrZero(away), Math.min(BOOMERANG.fast * 1.2, Math.max(speed * 1.15, BOOMERANG.slow)));
    emit(round, { type: 'bounce', block: bumper.id, position: { ...position }, strength: length(disc.velocity) });
    return;
  }
  const owner = disc.returning && ownerOf(round, disc);
  if (owner && (normal.x || normal.y) && !terrainOf(round).bodies.castSegment(disc.position, owner.position)) {
    // On its way home, with nothing in between: it slides along instead of tripping over the floor at its owner's feet.
    disc.velocity = add(disc.velocity, scale(normal, into * speed));
    return;
  }
  disc.velocity = scale(away, graze ? 1 : 0.75);
  // Skimming along a floor is not a bounce.
  if (graze && (normal.x || normal.y)) return;
  disc.bounces += 1;
  if (into > BOOMERANG.headOn || disc.bounces > BOOMERANG.bounces || !normal.x && !normal.y) drop(round, disc);
  else emit(round, { type: 'boomerang', seat: disc.owner, action: 'bounce', position: { ...position } });
}

/** Out of spin: from here on it only falls, and hurts nobody. */
function drop(round: State, disc: Disc): void {
  disc.resting = true;
  disc.returning = undefined;
  disc.velocity = scale(disc.velocity, 0.2);
  emit(round, { type: 'boomerang', seat: disc.owner, action: 'drop', position: { ...disc.position } });
}

/** Fall, lie still, and ride along on whatever moves. */
function lie(round: State, disc: Disc): void {
  const terrain = terrainOf(round);
  free(terrain, disc);
  const carrier = supportOf(round, disc.position)?.velocity;
  const fall = { x: carrier?.x ?? disc.velocity.x, y: Math.min(TUNING.maxFallSpeed, disc.velocity.y + TUNING.gravity * DT) };
  const moved = terrain.moveBox(disc.position, fall, TUNING.bodyHalfSize, DT);
  disc.position = moved.position;
  disc.velocity = moved.grounded ? { x: 0, y: 0 } : moved.velocity;
}

/** Two that meet knock each other away: a good throw is a block. */
function clash(round: State, discs: readonly Disc[], starts: readonly Vec2[]): void {
  discs.forEach((a, i) => discs.slice(i + 1).forEach((b, j) => {
    if (a.resting || b.resting || a.owner === b.owner) return;
    const [from, against] = [starts[i], starts[i + 1 + j]];
    const contact = movingCircleContact({ start: from, end: a.position }, { start: against, end: b.position }, BOOMERANG.radius * 2 + 8);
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

/** The point between two others that is nearest to a third. */
function closest(from: Vec2, to: Vec2, spot: Vec2): Vec2 {
  const way = sub(to, from);
  const long = dot(way, way);
  return long ? add(from, scale(way, Math.max(0, Math.min(1, dot(sub(spot, from), way) / long)))) : from;
}

function strike(round: State, disc: Disc, from: Vec2): void {
  const { oneHit } = round.rules;
  if (disc.resting || oneHit && round.over) return;
  for (const rival of alive(round)) {
    const { seat, position } = rival;
    if (!canHurt(round, disc.owner, seat) || round.tick - (disc.struck[seat] ?? -Infinity) < BOOMERANG.again || oneHit && rival.immuneUntil > round.tick) continue;
    const nearest = closest(from, disc.position, position);
    // Anywhere along its way this tick counts, also for somebody who ran into it from behind. Walls still cover.
    if (distance(nearest, position) > BOOMERANG.reach + BODY_RADIUS || terrainOf(round).bodies.castSegment(nearest, position)) continue;
    disc.struck[seat] = round.tick;
    if (oneHit) rival.cutBy ??= disc.owner;
    else {
      const direction = normalizeOrZero(length(disc.velocity) > 1 ? disc.velocity : sub(position, disc.position));
      hit(round, rival, disc.owner, 'boomerang', direction, between(1, 1.8, disc.charge!) * (disc.returning ? 1.5 : 1));
    }
  }
}

/** Back in the owner's hand. A clean catch gives the throw back too. */
function taken(round: State, disc: Disc): boolean {
  const owner = ownerOf(round, disc);
  const loose = disc.resting || disc.returning || disc.bounces > 0;
  if (!owner || !loose || distance(owner.position, disc.position) > BOOMERANG.catchRadius) return false;
  emit(round, { type: 'boomerang', seat: owner.seat, action: disc.resting ? 'pickup' : 'catch', position: { ...disc.position } });
  if (!disc.resting) owner.ammo += 1;
  if (owner.ammo <= 0) arm(round, owner);
  // Winding up takes long enough. A cooldown means an empty hand.
  owner.cooldown = 0;
  return true;
}

function lost(round: State, disc: Disc): boolean {
  const owner = ownerOf(round, disc);
  const { x, y } = disc.position;
  const astray = y >= (round.water ?? Infinity) || x < -OFFSTAGE || x > WIDTH + OFFSTAGE || outOfHalf(round, x, disc.owner);
  // Without an owner it still ends its flight, and then there is nowhere to go.
  if (!astray && (owner || !disc.resting && !disc.returning && disc.age < disc.turnAt)) return false;
  emit(round, { type: 'boomerang', seat: disc.owner, action: 'lost', position: { x, y } });
  if (!owner) return true;
  owner.cooldown = owner.reload = owner.ammo === Infinity ? BOOMERANG.fresh : BOOMERANG.reload;
  if (owner.ammo <= 0) arm(round, owner);
  return true;
}

/** Picking up another weapon gives up the boomerang that is still out there. */
export function forsake(round: State, seat: Seat): void {
  const disc = discOf(round, seat);
  if (!disc) return;
  round.shots = round.shots.filter(shot => shot !== disc);
  emit(round, { type: 'boomerang', seat, action: 'lost', position: { ...disc.position } });
}
