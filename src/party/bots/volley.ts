import { add, clampLength, distance, dot, RectCollisionWorld, scale, sub, vec, type Vec2 } from '@hookblast/physics';
import { physicsAt } from '../sim/physics';
import { BODY_RADIUS, DT, HAMMER, TILE, VOLLEY } from '../sim/tuning';
import { aimAt, rallyPace } from '../sim/queries';
import type { State } from '../sim/state';
import { WIDTH, type Input, type Player, type Round, type Seat } from '../sim/types';
import { pointing, turnTo } from './hand';
import { mindOf, roll, wander, type Mind } from './mind';
import { steer } from './moves';

const MIDDLE = WIDTH / 2;
/** Heights of a standing player, and of a ball resting on their head. */
const standing = (round: Round): number => round.blocks[0].y - BODY_RADIUS;
const bumping = (round: Round): number => standing(round) - VOLLEY.radius - BODY_RADIUS;

const forward = (seat: Seat): number => (seat < 2 ? 1 : -1);
const homeSide = (seat: Seat, x: number): boolean => (x < MIDDLE) === (seat < 2);

/** Follow the ball until it lands, one spot per tick. Players and their blasts are not in the picture. */
export function flight(round: Round, position: Vec2, velocity: Vec2, longest = 240): Vec2[] {
  const { radius: r } = round.ball!;
  const court = courtOf(round, r);
  const floor = round.blocks[0].y - r;
  const time = DT * rallyPace(round);
  const gravity = VOLLEY.gravity * time;
  const spots = [position];
  let at = position;
  let speed = velocity;
  while (spots.length < longest) {
    const fast = Math.hypot(speed.x, speed.y);
    speed = clampLength(speed, Math.min(VOLLEY.fastest, Math.max(fast * 0.992, Math.min(fast, VOLLEY.cruise))));
    const move = scale(add(speed, vec(0, gravity / 2)), time);
    const wall = court.castSegment(at, add(at, move));
    at = add(at, scale(move, wall?.fraction ?? 1));
    speed = { x: speed.x, y: speed.y + gravity * (wall?.fraction ?? 1) };
    spots.push(at);
    if (!wall) continue;
    if (at.y >= floor - 0.01) break;
    at = add(at, scale(wall.normal, 0.01));
    speed = sub(speed, scale(wall.normal, 1.8 * dot(wall.normal, speed)));
  }
  return spots;
}

const courts = new WeakMap<Round, RectCollisionWorld>();

function courtOf(round: Round, r: number): RectCollisionWorld {
  let court = courts.get(round);
  if (!court) {
    courts.set(round, court = new RectCollisionWorld(round.blocks.filter(({ kind }) => kind !== 'anchor').map(({ x, y, width, height }) => ({
      x: x - r, y: y - r, width: width + r * 2, height: height + r * 2,
    }))));
  }
  return court;
}

const paths = new WeakMap<Round, { tick: number; path: Vec2[] }>();

/** The ball's path from here, worked out once a tick for everyone. */
function pathOf(round: Round): Vec2[] {
  const known = paths.get(round);
  if (known?.tick === round.tick) return known.path;
  const { position, velocity } = round.ball!;
  const path = flight(round, position, velocity);
  paths.set(round, { tick: round.tick, path });
  return path;
}

/** Where and when the ball comes down to bumping height. */
export interface Drop {
  x: number;
  ticks: number;
}

function dropOf(round: Round): Drop {
  const path = pathOf(round);
  const low = bumping(round);
  const first = path.findIndex(({ y }, i) => i > 0 && y >= low && y > path[i - 1].y);
  const ticks = first < 0 ? path.length - 1 : first;
  return { x: path[ticks].x, ticks: ticks + Math.max(0, round.ball!.servedAt - round.tick) };
}

/** Ticks a player needs to get under a spot, coming down first when in the air. */
const need = (round: Round, { position }: Player, x: number): number =>
  Math.max(0, Math.abs(position.x - x) - 32) / (physicsAt(round, position).move.groundControlSpeed * DT * 0.9) + Math.max(0, standing(round) - position.y) / 9;
const reaches = (round: Round, player: Player, { x, ticks }: Drop): boolean => need(round, player, x) < ticks;

/** Whether this ball is mine. People get first call on what they can reach and go for. */
export function isMine(round: Round, seat: Seat, drop: Drop): boolean {
  const self = round.players[seat];
  const mate = round.players[seat ^ 1];
  const gap = drop.x - mate.position.x;
  if (mate.driver.kind === 'human') {
    // One that comes right down to them is theirs, even if they sleep through it.
    const there = Math.abs(gap) < 65;
    const going = mate.velocity.x * gap > 0 && Math.abs(mate.velocity.x) > 60;
    const mine = need(round, self, drop.x);
    const theirs = need(round, mate, drop.x);
    // Step in immediately if we're clearly closer and they aren't running for it; otherwise give them room while there's time.
    return !(there || reaches(round, mate, drop) && (going || theirs <= mine + 6 && drop.ticks > mine + 16));
  }
  const mine = need(round, self, drop.x);
  const theirs = need(round, mate, drop.x);
  return mine === theirs ? Math.abs(drop.x - self.position.x) < Math.abs(gap) || seat < mate.seat && self.position.x === mate.position.x : mine < theirs;
}

/** Sky Volley, for one tick. */
export function playVolley(round: Round, mind: Mind): Input {
  const { seat, skill, style } = mind;
  const self = round.players[seat];
  const ball = round.ball!;
  const way = forward(seat);
  const input: Input = { move: 0, jump: false, hook: false, fire: false, aim: self.aim };

  // Someone touched it: read the new flight, a little late and a little wrong.
  const ballNow = `${(round as State).rally.touches} ${ball.servedAt}`;
  if (ballNow !== mind.read) {
    mind.read = ballNow;
    mind.startledUntil = round.tick + skill.reaction;
    // Nobody reads a smash as well as a lob, but keep the error bounded so fast shots are still playable.
    mind.misread = wander(mind) * skill.misread * Math.min(1.4, Math.max(0.6, Math.hypot(ball.velocity.x, ball.velocity.y) / 900));
    mind.miss = wander(mind) * skill.error;
    mind.smashing = roll(mind) < skill.tricks * (0.35 + style.blasts * 0.6);
    mind.runUp = roll(mind) < 0.45 + skill.tricks * 0.5;
  }
  turnTo(mind, sub(ball.position, self.position), skill.turn);
  if (round.tick < mind.startledUntil) return { ...input, move: mind.last.move, aim: pointing(mind) };

  const drop = dropOf(round);
  const mate = round.players[seat ^ 1];
  // Cover the opposite zone from a human partner; between bots, the careful one stays back.
  const humanFront = Math.abs(mate.position.x - MIDDLE) < MIDDLE * 0.52;
  const front = mate.driver.kind === 'human' ? !humanFront : style.caution < mindOf(round, mate.seat).style.caution;
  let to = MIDDLE - way * MIDDLE * (front ? 0.34 : 0.72);
  let jump = false;
  if (homeSide(seat, drop.x)) {
    if (isMine(round, seat, drop)) {
      // The misreading shrinks as the ball gets closer, so late touches still connect.
      const sure = Math.min(1, 0.15 + drop.ticks / 70);
      const x = drop.x + mind.misread * sure;
      to = x - way * 16;
      // From deep in the court only a run-up carries the ball over the net.
      if (mind.runUp && Math.abs(x - MIDDLE) > 230) to = drop.ticks > 10 ? x - way * 62 : x + way * 60;
      const meet = mind.smashing && !self.cooldown ? spikeAt(round, seat) : undefined;
      if (meet) {
        to = meet.x - way * 95;
        jump = self.grounded ? meet.ticks < 30 : self.airJumpsUsed === 0 && meet.ticks < 13 && self.velocity.y > -250;
      }
    } else if (mate.driver.kind === 'human') {
      // Cover the other half of our court so a deflection or deep lob doesn't land unguarded.
      const coverBack = Math.abs(drop.x - MIDDLE) < MIDDLE * 0.5;
      to = MIDDLE - way * MIDDLE * (coverBack ? 0.74 : 0.32);
    } else {
      // Behind another bot for whatever slips through.
      to = drop.x - way * 75;
      if (to < 30 || to > WIDTH - 30) to = drop.x + way * 150;
    }
  }
  return { ...input, move: steer(self, to), jump: jump && !self.previousJump, ...shoot(round, mind, self, drop) };
}

/** Where the ball can be met in the air on this side, high enough to spike it over. */
function spikeAt(round: Round, seat: Seat): Drop | undefined {
  const path = pathOf(round);
  const net = round.blocks.find(({ kind }) => kind === 'net')?.y ?? 22 * TILE;
  const ticks = path.findIndex(({ x, y }, i) => i > 8 && y > net - 150 && y < net - 40 && y > path[i - 1].y && homeSide(seat, x));
  return ticks < 0 ? undefined : { x: path[ticks].x, ticks };
}

/** Hammer-spike the ball when in reach, or hook-yank a ball nobody can catch. */
function shoot(round: Round, mind: Mind, self: Player, drop: Drop): Pick<Input, 'aim' | 'fire' | 'hook'> {
  const { seat, skill } = mind;
  const path = pathOf(round);
  const ball = round.ball!;
  const way = forward(seat);
  const wait = { fire: false, hook: false };
  if (round.tick < ball.servedAt || !homeSide(seat, ball.position.x)) return { ...wait, aim: pointing(mind) };
  // Out of everyone's reach: any touch beats none, if this side still has its hook-yank left.
  const canTug = (round as State).rally.tugged !== (seat >> 1);
  const lost = homeSide(seat, drop.x) && ![self, round.players[seat ^ 1]].some(player => reaches(round, player, drop)) && drop.ticks < 42;
  if (lost && canTug && skill.tricks > 0.05 && self.hook.phase === 'idle' && distance(ball.position, self.position) < 460) {
    const off = turnTo(mind, sub(path[Math.min(path.length - 1, 5)], self.position), skill.turn);
    return { fire: false, hook: off < 0.08 && !self.previousHook, aim: pointing(mind) };
  }
  if (self.hook.phase === 'flying') return { fire: false, hook: true, aim: pointing(mind) };
  if (self.cooldown || round.tick < mind.fireAt) return { ...wait, aim: pointing(mind) };

  const dist = distance(ball.position, self.position);
  if (self.weapon === 'grenade') {
    if (dist > 650) return { ...wait, aim: pointing(mind) };
    const lead = path[Math.min(path.length - 1, Math.round(dist / physicsAt(round, self.position).grenade.speed / DT))];
    const wanted = aimAt(round, self.position, { x: lead.x - way * 22, y: lead.y + 18 });
    if (!wanted) return { ...wait, aim: pointing(mind) };
    const off = turnTo(mind, wanted, skill.turn);
    const aim = pointing(mind);
    if (off > 0.12) return { ...wait, aim };
    return { aim, fire: true, hook: false };
  }
  if (dist > HAMMER.range + ball.radius) return { ...wait, aim: pointing(mind) };
  // Aim over the net: steep downward spike when high, clean upward arc when low.
  const high = ball.position.y < 640 && Math.abs(ball.position.x - MIDDLE) < 380;
  const targetAim = high ? vec(way * 0.88, 0.45) : vec(way * 0.78, -0.62);
  const angle = Math.atan2(targetAim.y, targetAim.x) + mind.miss;
  const off = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn);
  const aim = pointing(mind);
  if (off > 0.45) return { ...wait, aim };
  mind.fireAt = round.tick + 34;
  return { aim, fire: true, hook: false };
}
