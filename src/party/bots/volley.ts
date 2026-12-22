import { add, clampLength, distance, dot, normalizeOrZero, RectCollisionWorld, scale, sub, vec, type Vec2 } from '@hookblast/physics';
import { aimAt } from '../sim/queries';
import { BODY_RADIUS, DT, GRENADE, TUNING, VOLLEY } from '../sim/tuning';
import type { State } from '../sim/state';
import { WIDTH, type Input, type Player, type Round, type Seat } from '../sim/types';
import { pointing, turnTo } from './hand';
import { mindOf, roll, wander, type Mind } from './mind';
import { steer } from './moves';

const MIDDLE = WIDTH / 2;
/** Heights of a standing player, and of a ball resting on their head. */
const standing = (round: Round): number => round.blocks[0].y - BODY_RADIUS;
const bumping = (round: Round): number => standing(round) - VOLLEY.radius - BODY_RADIUS;
const RUN = TUNING.groundControlSpeed * DT;

const forward = (seat: Seat): number => (seat < 2 ? 1 : -1);
const homeSide = (seat: Seat, x: number): boolean => (x < MIDDLE) === (seat < 2);

/** Follow the ball until it lands, one spot per tick. Players and their blasts are not in the picture. */
export function flight(round: Round, position: Vec2, velocity: Vec2, longest = 240): Vec2[] {
  const { radius: r } = round.ball!;
  const court = courtOf(round, r);
  const floor = round.blocks[0].y - r;
  const spots = [position];
  let at = position;
  let speed = velocity;
  while (spots.length < longest) {
    const fast = Math.hypot(speed.x, speed.y);
    speed = clampLength(speed, Math.min(VOLLEY.fastest, Math.max(fast * 0.992, Math.min(fast, VOLLEY.cruise))));
    const move = scale(add(speed, vec(0, VOLLEY.gravity * DT / 2)), DT);
    const wall = court.castSegment(at, add(at, move));
    at = add(at, scale(move, wall?.fraction ?? 1));
    speed = { x: speed.x, y: speed.y + VOLLEY.gravity * DT * (wall?.fraction ?? 1) };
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
  Math.max(0, Math.abs(position.x - x) - 32) / (RUN * 0.9) + Math.max(0, standing(round) - position.y) / 9;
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
  const net = round.blocks.find(({ kind }) => kind === 'net')!.y;
  const ticks = path.findIndex(({ x, y }, i) => i > 8 && y > net - 150 && y < net - 40 && y > path[i - 1].y && homeSide(seat, x));
  return ticks < 0 ? undefined : { x: path[ticks].x, ticks };
}

/** Shoot the ball when that sends it over better than a bump would, or when nothing else can save it. */
function shoot(round: Round, mind: Mind, self: Player, drop: Drop): Pick<Input, 'aim' | 'fire' | 'hook'> {
  const { seat, skill } = mind;
  const path = pathOf(round);
  const ball = round.ball!;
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
  let ticks = distance(ball.position, self.position) / GRENADE.speed / DT;
  for (let i = 0; i < 2; i++) ticks = distance(path[Math.min(path.length - 1, Math.round(ticks))], self.position) / GRENADE.speed / DT;
  const index = Math.round(ticks);
  if (index >= path.length - 1) return { ...wait, aim: pointing(mind) };
  const spot = path[index];
  const incoming = scale(sub(path[index + 1], spot), 0.25 / DT);
  const reach = ball.radius + GRENADE.radius;
  const straight = normalizeOrZero(sub(spot, self.position));
  let best = 0;
  let wanted = spot;
  // Touch it low for a lob, high for a spike.
  for (const high of mind.smashing ? [0, reach * 0.33, reach * 0.6, reach * 0.83] : [0]) {
    // The grenade goes off where it touches: that far off the line through the middle, that far before it.
    const across = straight.x < 0 ? { x: -straight.y, y: straight.x } : { x: straight.y, y: -straight.x };
    const touch = add(scale(straight, -Math.sqrt(reach ** 2 - high ** 2)), scale(across, high));
    const sent = normalizeOrZero(scale(touch, -1));
    const lifted = normalizeOrZero(vec(sent.x, sent.y - 0.22 * Math.abs(sent.x)));
    const after = flight(round, spot, add(incoming, scale(lifted, VOLLEY.smash)));
    const value = worthOf(round, seat, after, lost, mind.smashing);
    if (value > best) [best, wanted] = [value, add(spot, scale(across, high))];
  }
  const line = aimAt(self.position, wanted) ?? sub(wanted, self.position);
  const angle = Math.atan2(line.y, line.x) + mind.miss;
  const off = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn);
  const aim = pointing(mind);
  // With time to spare, wait for a ball nobody can get.
  if (!best || off > 0.04 || best < 1 && !lost && drop.ticks > 45 && skill.tricks > 0.3) return { ...wait, aim };
  mind.fireAt = round.tick + 60;
  return { aim, fire: true, hook: false };
}

/** What a shot at the ball is worth: 0 to keep it, above 1 for one the others cannot reach. */
function worthOf(round: Round, seat: Seat, after: Vec2[], lost: boolean, smashing: boolean): number {
  const lands = after.at(-1)!;
  const ticks = after.length;
  if (homeSide(seat, lands.x)) return lost && ticks > 70 ? 0.1 : 0;
  if (!smashing) return lost ? 0.2 : 0;
  const rivals = round.players.filter(player => player.seat >> 1 !== seat >> 1);
  const late = Math.min(...rivals.map(player => need(round, player, lands.x) + (dozing(round, player) ? 60 : 0))) - ticks;
  return late > -12 ? 1.5 + late / 100 : Math.max(0.1, 0.9 - ticks / 150);
}

/** Someone who has not moved for a while. Everybody on the court can see that. */
const dozing = (round: Round, { velocity, seat }: Player): boolean => {
  const still = Math.abs(velocity.x) < 5 && Math.abs(velocity.y) < 5;
  let since = stood.get(round);
  if (!since) stood.set(round, since = []);
  if (!still) since[seat] = round.tick;
  return round.tick - (since[seat] ?? round.startsAt) > 240;
};
const stood = new WeakMap<Round, number[]>();
