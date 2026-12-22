import { add, clampLength, distance, dot, RectCollisionWorld, scale, sub, vec, type Vec2 } from '@hookblast/physics';
import { aimAt } from '../sim/queries';
import type { State } from '../sim/state';
import { BODY_RADIUS, DT, FUSE, GRENADE, TUNING, VOLLEY } from '../sim/tuning';
import { WIDTH, type Input, type Player, type Round, type Seat } from '../sim/types';
import { pointing, turnTo } from './hand';
import { mindOf, roll, wander, type Mind } from './mind';
import { steer } from './moves';
import { isMine, type Drop } from './volley';

const MIDDLE = WIDTH / 2;
const standing = (round: Round): number => round.blocks[0].y - BODY_RADIUS;
const bumping = (round: Round): number => standing(round) - VOLLEY.radius - BODY_RADIUS;
const RUN = TUNING.groundControlSpeed * DT;

const forward = (seat: Seat): number => (seat < 2 ? 1 : -1);
const homeSide = (seat: Seat, x: number): boolean => (x < MIDDLE) === (seat < 2);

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

/** Predict the bomb's bouncing path across walls, net, and floor. */
function fuseFlight(round: Round, position: Vec2, velocity: Vec2, longest = 150): Vec2[] {
  const { radius: r } = round.ball!;
  const court = courtOf(round, r);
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
    at = add(at, scale(wall.normal, 0.01));
    speed = sub(speed, scale(wall.normal, (1 + FUSE.bounce) * dot(wall.normal, speed)));
  }
  return spots;
}

const paths = new WeakMap<Round, { tick: number; path: Vec2[] }>();

function pathOf(round: Round): Vec2[] {
  const known = paths.get(round);
  if (known?.tick === round.tick) return known.path;
  const { position, velocity } = round.ball!;
  const path = fuseFlight(round, position, velocity);
  paths.set(round, { tick: round.tick, path });
  return path;
}

/** Next intercept where the bomb is low enough to bump on our side. */
function interceptOf(round: Round, seat: Seat): Drop {
  const path = pathOf(round);
  const low = bumping(round) - 24;
  const first = path.findIndex(({ x, y }, i) => i > 0 && homeSide(seat, x) && y >= low);
  const ticks = first < 0 ? Math.min(30, path.length - 1) : first;
  return { x: path[ticks].x, ticks: ticks + Math.max(0, round.ball!.servedAt - round.tick) };
}

const need = (round: Round, { position }: Player, x: number): number =>
  Math.max(0, Math.abs(position.x - x) - 32) / (RUN * 0.9) + Math.max(0, standing(round) - position.y) / 9;

/** Fuse Crew (2v2 hot-potato ticking bomb), for one tick. */
export function playFuse(round: Round, mind: Mind): Input {
  const { seat, skill, style } = mind;
  const self = round.players[seat];
  const ball = round.ball!;
  const way = forward(seat);
  const urgent = (ball.fuse ?? FUSE.maxFuse) < 180;
  const input: Input = { move: 0, jump: false, hook: false, fire: false, aim: self.aim };

  // Re-evaluate whenever the bomb is touched or newly served.
  const ballNow = `${(round as State).rally.touches} ${ball.servedAt}`;
  if (ballNow !== mind.read) {
    mind.read = ballNow;
    mind.startledUntil = round.tick + Math.max(1, urgent ? Math.floor(skill.reaction * 0.5) : skill.reaction);
    mind.misread = wander(mind) * skill.misread * (urgent ? 0.5 : 0.9);
    mind.miss = wander(mind) * skill.error;
    mind.smashing = roll(mind) < (urgent ? 0.85 : skill.tricks * (0.45 + style.blasts * 0.55));
    mind.runUp = roll(mind) < 0.65 + skill.tricks * 0.3;
  }
  turnTo(mind, sub(ball.position, self.position), skill.turn);
  if (round.tick < mind.startledUntil) return { ...input, move: mind.last.move, aim: pointing(mind) };

  const drop = interceptOf(round, seat);
  const mate = round.players[seat ^ 1];
  const onOurSide = homeSide(seat, ball.position.x);
  const headingHere = homeSide(seat, drop.x);

  // Default court positioning: cover mid/backcourt ready for returns.
  const humanFront = Math.abs(mate.position.x - MIDDLE) < MIDDLE * 0.52;
  const front = mate.driver.kind === 'human' ? !humanFront : style.caution < mindOf(round, mate.seat).style.caution;
  let to = MIDDLE - way * MIDDLE * (front ? 0.36 : 0.7);
  let jump = false;

  if (onOurSide || headingHere) {
    const chaseX = onOurSide && ball.position.y > bumping(round) - 70 ? ball.position.x : drop.x;
    const chase: Drop = { x: chaseX, ticks: onOurSide && ball.position.y > bumping(round) - 70 ? 6 : drop.ticks };
    if (isMine(round, seat, chase) || (urgent && Math.abs(self.position.x - chaseX) < 260)) {
      const sure = Math.min(1, 0.15 + chase.ticks / 65);
      const x = chaseX + mind.misread * sure;
      // Stand slightly on the behind-side of the bomb so our bump launches it across the net.
      to = x - way * 22;
      if (mind.runUp && Math.abs(x - MIDDLE) > 220) to = chase.ticks > 10 ? x - way * 64 : x + way * 55;
      // Jump to meet a mid-air bomb and send it back over the net immediately.
      const dy = self.position.y - ball.position.y;
      const dx = Math.abs(ball.position.x - self.position.x);
      if (onOurSide && dy > 70 && dy < 260 && dx < 125 && (urgent || ball.velocity.y > -120)) {
        jump = self.grounded || (self.airJumpsUsed === 0 && self.velocity.y > -200 && dy > 120);
      }
    } else if (mate.driver.kind === 'human') {
      const coverBack = Math.abs(chaseX - MIDDLE) < MIDDLE * 0.5;
      to = MIDDLE - way * MIDDLE * (coverBack ? 0.74 : 0.34);
    } else {
      to = chaseX - way * 90;
      if (to < 40 || to > WIDTH - 40) to = chaseX + way * 150;
    }
  }

  return {
    ...input,
    move: steer(self, to),
    jump: jump && !self.previousJump,
    ...act(round, mind, self, drop, onOurSide, urgent),
  };
}

/** Decide whether to hook-yank or blast the bomb with a grenade. */
function act(
  round: Round,
  mind: Mind,
  self: Player,
  drop: Drop,
  onOurSide: boolean,
  urgent: boolean,
): Pick<Input, 'aim' | 'fire' | 'hook'> {
  const { seat, skill } = mind;
  const ball = round.ball!;
  const way = forward(seat);
  const path = pathOf(round);
  const wait = { fire: false, hook: false };

  if (self.hook.phase === 'flying') return { fire: false, hook: true, aim: pointing(mind) };
  if (round.tick < ball.servedAt) return { ...wait, aim: pointing(mind) };

  const team = seat >> 1;
  const canTug = (round as State).rally.tugged !== team;

  if (onOurSide) {
    // Hook-yank if the bomb is stuck in a corner or out of quick reach on our side.
    const inCorner = (way > 0 && ball.position.x < 190) || (way < 0 && ball.position.x > WIDTH - 190);
    const outOfReach = need(round, self, drop.x) > Math.max(18, drop.ticks) && (urgent || drop.ticks < 36);
    const dist = distance(ball.position, self.position);
    if (canTug && (inCorner || outOfReach) && skill.tricks > 0.05 && self.hook.phase === 'idle' && dist < 500) {
      const target = path[Math.min(path.length - 1, 5)];
      const off = turnTo(mind, sub(target, self.position), skill.turn);
      return { fire: false, hook: off < 0.08 && !self.previousHook, aim: pointing(mind) };
    }

    // Blast the bomb across the net!
    if (self.cooldown || round.tick < mind.fireAt) return { ...wait, aim: pointing(mind) };
    let ticks = dist / GRENADE.speed / DT;
    for (let i = 0; i < 2; i++) ticks = distance(path[Math.min(path.length - 1, Math.round(ticks))], self.position) / GRENADE.speed / DT;
    const index = Math.min(path.length - 1, Math.round(ticks));
    const spot = path[index];
    if (!homeSide(seat, spot.x)) return { ...wait, aim: pointing(mind) };

    // Aim slightly behind and below the bomb so the blast knocks it up and over the net.
    const offset = vec(-way * (ball.radius * 0.7), ball.radius * 0.55);
    const wanted = add(spot, offset);
    const line = aimAt(self.position, wanted) ?? sub(wanted, self.position);
    const angle = Math.atan2(line.y, line.x) + mind.miss * (urgent ? 0.5 : 1);
    const off = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn);
    const aim = pointing(mind);

    const shouldBlast = urgent || mind.smashing || inCorner || dist > 220;
    if (!shouldBlast || off > 0.07) return { ...wait, aim };
    mind.fireAt = round.tick + (urgent ? 22 : 48);
    return { aim, fire: true, hook: false };
  }

  // Bomb is on the enemy side: occasionally lob a grenade toward the net to knock it deeper onto their side.
  if (self.cooldown || round.tick < mind.fireAt) return { ...wait, aim: pointing(mind) };
  const nearNet = Math.abs(ball.position.x - MIDDLE) < 280;
  if (!nearNet && !(urgent && roll(mind) < 0.04)) return { ...wait, aim: pointing(mind) };

  const target = vec(MIDDLE + way * Math.min(180, Math.abs(ball.position.x - MIDDLE)), Math.min(ball.position.y, 760));
  const line = aimAt(self.position, target) ?? sub(target, self.position);
  const angle = Math.atan2(line.y, line.x) + mind.miss;
  const off = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn);
  const aim = pointing(mind);
  if (off > 0.07) return { ...wait, aim };
  mind.fireAt = round.tick + (urgent ? 55 : 95);
  return { aim, fire: true, hook: false };
}
