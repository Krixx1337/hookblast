import { distance, RectCollisionWorld, type Vec2 } from '@hookblast/physics';
import { wallsOf } from './beachball';
import { explode, influence, untouchable } from './combat';
import { pushBall } from './events';
import { detach, dropHook } from './hooks';
import { canHurt } from './rules';
import { shotNumbers } from './shots';
import { outOfHalf } from './sides';
import { alive, emit, random, type Body, type State } from './state';
import { physicsAt } from './physics';
import { blockAt, terrainOf } from './terrain';
import { BODY_RADIUS, HURT_RADIUS } from './tuning';
import type { Seat, Shot } from './types';

/**
 * Switcheroo: an orb whose owner trades place and speed with the rival or ball it hits. It sticks to walls and floors,
 * and flying or stuck, its owner can go there and arrive with a bang.
 */

/** How much it counts for a knockout. Older pushes are gone by then, and a good hit afterwards is worth more. */
const CREDIT = 800;

/**
 * The nearest place where a box this big is free of walls and still has the spot inside it. Nothing can be between
 * the two, so this never takes anybody through a wall.
 */
export function fitAround(walls: RectCollisionWorld, spot: Vec2, half: number): Vec2 | undefined {
  const near = walls.rectangles.filter(({ x, y, width, height }) =>
    x < spot.x + half * 2 && x + width > spot.x - half * 2 && y < spot.y + half * 2 && y + height > spot.y - half * 2);
  // The nearest one is where it is, or right up against some wall. A spot right on a wall counts too.
  const along = (at: number, edges: number[]) => [at, ...edges].filter(one => Math.abs(one - at) <= half + 0.02);
  const xs = along(spot.x, near.flatMap(({ x, width }) => [x - half - 0.01, x + width + half + 0.01]));
  const ys = along(spot.y, near.flatMap(({ y, height }) => [y - half - 0.01, y + height + half + 0.01]));
  return xs.flatMap(x => ys.map(y => ({ x, y }))).sort((a, b) => distance(a, spot) - distance(b, spot))
    .find(place => !walls.overlapsBox(place, { x: half, y: half }));
}

const fitBody = (round: State, spot: Vec2): Vec2 | undefined => fitAround(terrainOf(round).bodies, spot, BODY_RADIUS);

/** Put somebody somewhere else, without having crossed what is in between. */
function place(round: State, player: Body, position: Vec2, velocity: Vec2): void {
  player.position = { ...position };
  player.velocity = { ...velocity };
  player.hook.position = { ...position };
  // The balls look at the way from here to where a body is at the end of the tick.
  for (const starts of [round.rally.starts, round.pitch?.starts]) if (starts?.[player.seat]) starts[player.seat] = { ...position };
  Object.assign(player, { grounded: false, coyote: 0, footing: 0, swappedAt: round.tick });
}

/** Whoever swaps on purpose has nobody else to blame for where they end up. */
function letGoOf(round: State, player: Body): void {
  detach(round, player, false);
  player.influences = [];
}

const gone = ({ out, caught, taken, crushedBy }: Body): boolean => !!out || !!caught || !!taken || crushedBy !== undefined;

/** Where a body would be if it went to this orb, if it can. */
function roomAt(round: State, { position, owner }: Shot): Vec2 | undefined {
  const to = fitBody(round, position);
  return to && !outOfHalf(round, to.x, owner) ? to : undefined;
}

/** Go where your own orb is, as fast as it flies, and push away everybody there. Nothing happens when there is no room for a body. */
export function swapWithOrb(round: State, player: Body, orb: Shot): void {
  const to = roomAt(round, orb);
  if (!to) return;
  const from = player.position;
  letGoOf(round, player);
  place(round, player, to, orb.velocity);
  round.shots = round.shots.filter(shot => shot !== orb);
  emit(round, { type: 'swap', seat: player.seat, with: 'orb', from: { ...from }, to });
  explode(round, to, player.seat, 'swap', physicsAt(round, to).swap.burst);
}

function swapWithRival(round: State, owner: Body, rival: Body): boolean {
  const [mine, theirs] = [owner, rival].map(({ position, velocity, tumble }) => ({ position, velocity, tumble }));
  if (outOfHalf(round, theirs.position.x, owner.seat) || outOfHalf(round, mine.position.x, rival.seat)) return false;
  letGoOf(round, owner);
  letGoOf(round, rival);
  place(round, owner, theirs.position, theirs.velocity);
  place(round, rival, mine.position, mine.velocity);
  // Being thrown goes with the speed.
  [owner.tumble, rival.tumble] = [theirs.tumble, mine.tumble];
  influence(round, rival, owner.seat, 'swap', CREDIT);
  emit(round, { type: 'swap', seat: owner.seat, with: rival.seat, from: { ...mine.position }, to: { ...theirs.position } });
  return true;
}

/**
 * Trade with the ball, for the events that have one. It is bigger than a body, so it needs room of its own. Returns the
 * speed it has now, or nothing if it doesn't fit.
 */
export function swapWithBall(round: State, seat: Seat): Vec2 | undefined {
  const ball = round.ball!;
  const player = round.players[seat];
  const to = fitBody(round, ball.position);
  const spot = fitAround(new RectCollisionWorld(wallsOf(round)), player.position, ball.radius);
  if (!to || !spot || outOfHalf(round, to.x, seat)) return undefined;
  const { position: from, velocity } = player;
  for (const holder of round.players) if (holder.hauling !== undefined) dropHook(round, holder);
  letGoOf(round, player);
  place(round, player, to, ball.velocity);
  ball.position = spot;
  ball.velocity = { ...velocity };
  emit(round, { type: 'swap', seat, with: 'ball', from: { ...from }, to });
  return ball.velocity;
}

/** Whoever this orb went off against. They are all still where they were when it did. */
function struckBy(round: State, orb: Shot): Seat | 'ball' | undefined {
  const { radius } = shotNumbers(round, orb.position, 'swap');
  const near = alive(round).filter(({ seat, position }) => canHurt(round, orb.owner, seat) && distance(position, orb.position) < HURT_RADIUS + radius);
  const [rival] = near.sort((a, b) => distance(a.position, orb.position) - distance(b.position, orb.position));
  if (rival) return rival.seat;
  return round.ball && distance(round.ball.position, orb.position) < round.ball.radius + radius + 0.01 ? 'ball' : undefined;
}

const wet = (round: State, { position }: Shot): boolean => position.y >= (round.water ?? Infinity);

/** Leave an orb on the wall or floor it hit. False in the water, for lack of time, or where its owner couldn't go anyway. */
function stick(round: State, orb: Shot): boolean {
  const { position } = orb;
  const reach = shotNumbers(round, position, 'swap').radius + 2;
  if (wet(round, orb) || !roomAt(round, orb) || !terrainOf(round).shots.overlapsBox(position, { x: reach, y: reach })) return false;
  const block = blockAt(round, position);
  round.shots.push(Object.assign(orb, {
    resting: true, age: 0, velocity: { x: 0, y: 0 }, ...(block && { stuckTo: { block: block.id, x: position.x - block.x, y: position.y - block.y } }),
  }));
  return true;
}

/** Keep a stuck orb where it is, also on something that moves. False once its time is up, or its owner or what it is stuck to is gone. */
export function hang(round: State, orb: Shot): boolean {
  const { stuckTo, owner } = orb;
  orb.age += 1;
  if (stuckTo) {
    const block = round.blocks.find(({ id }) => id === stuckTo.block);
    if (!block || block.broken) return false;
    orb.position = { x: block.x + stuckTo.x, y: block.y + stuckTo.y };
  }
  return orb.age < physicsAt(round, orb.position).swap.stick && !wet(round, orb) && !gone(round.players[owner]);
}

/** What one orb does to what it hit. False when it just pops. */
function trade(round: State, orb: Shot, target: Seat | 'ball' | undefined): boolean {
  const owner = round.players[orb.owner];
  const free = (body: Body) => !gone(body) && body.swappedAt !== round.tick;
  if (round.over || orb.resting || gone(owner)) return false;
  // Whoever only knocked it away has no use for it.
  if (target === undefined) return orb.sentBy === undefined && stick(round, orb);
  if (!free(owner)) return false;
  if (target === 'ball') {
    pushBall(round, { by: owner.seat, weapon: 'swap', swap: true });
    return !free(owner);
  }
  const rival = round.players[target];
  return free(rival) && !untouchable(round, rival) && swapWithRival(round, owner, rival);
}

/** All orbs that went off this tick. Everybody trades once at most, and which orb comes first is luck, not the seat. */
export function landOrbs(round: State, orbs: readonly Shot[]): void {
  const left = orbs.map(orb => ({ orb, target: struckBy(round, orb) }));
  let ballGone = false;
  while (left.length) {
    const [{ orb, target }] = left.splice(left.length > 1 ? Math.floor(random(round) * left.length) : 0, 1);
    if (target === 'ball' && ballGone || !trade(round, orb, target)) emit(round, { type: 'fizzle', seat: orb.owner, position: { ...orb.position } });
    else ballGone ||= target === 'ball';
  }
}
