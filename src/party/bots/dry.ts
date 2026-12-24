import { distance } from '@hookblast/physics';
import { discOf } from '../sim/boomerangs';
import { physicsAt } from '../sim/physics';
import { floorUnder } from '../sim/queries';
import type { Body } from '../sim/state';
import { WIDTH, type Input, type Player, type Round } from '../sim/types';
import { footwork } from './blade';
import { poleAhead } from './carve';
import { chooseTarget, drag, fight, struggle } from './fight';
import { pounce, preyOf } from './ice';
import { reelsIn } from './loot';
import { roll, type Mind } from './mind';
import { begin, perform, rehearse, steer } from './moves';
import { escape } from './orb';
import { wayDown } from './paint';
import { crossing, rescue, swingBy } from './plans';
import { chooseSpot } from './spots';
import { adrift, floorAt, floorsOf, inside, nameOf, wayTo, type Floor } from './survey';
import { evade, threatTo } from './threats';
import { restless, tossOf } from './toss';

/** Last One Dry, for one tick. */
export function stayDry(round: Round, mind: Mind): Input {
  const self = round.players[mind.seat];
  // Ducks may throw balloons, but only people do: those still in have enough to dodge.
  if (self.out) return { move: 0, jump: false, hook: false, fire: false, aim: self.aim };
  chooseTarget(round, mind);
  if (!round.bomb && !round.paint) pounce(round, mind);
  if (self.weapon === 'boomerang') restless(round, mind);
  // Still taking in the hit: fingers stay where they were.
  if (round.tick < mind.startledUntil) return { ...mind.last, jump: false, fire: false, hook: mind.last.hook && self.holding === undefined };
  if (self.holding !== undefined && (self.grounded || floorUnder(round, self.position))) return drag(round, mind);

  evade(round, mind);
  if (!mind.run && !self.grounded && round.tick >= mind.planAt && falling(round, mind)) rescue(round, mind);
  if (!mind.run && self.grounded && round.tick >= mind.planAt) {
    const here = floorAt(round, self.position);
    if (round.water !== undefined && round.water - self.position.y < 65 || here && adrift(here, self.position.x)) rescue(round, mind);
  }
  const trade = escape(round, mind);
  if (trade) return { move: steer(self, homeward(round, self)), jump: false, hook: false, ...trade };
  if (!mind.run) swoop(round, mind);
  if (mind.run) {
    const input = follow(round, mind, self);
    if (input) return input;
  }
  if (self.heldBy !== undefined) return struggle(round, mind, self.grounded ? 0 : steer(self, homeward(round, self)));
  const arms = fight(round, mind, true);
  return { ...roam(round, mind, self), ...arms, hook: arms.hook || throwing(round, mind, self) };
}

/** Keep the button down until a thrown hook has had time to bite, or the crate is here. */
const throwing = (round: Round, mind: Mind, self: Player): boolean =>
  round.tick < mind.grabUntil && self.hook.phase === 'flying' || reelsIn(round, mind, self as Body);

/** With a boomerang circling: up a rope and right through somebody, once for each time it circles. */
function swoop(round: Round, mind: Mind): void {
  const { seat, target, skill, style, sights } = mind;
  const disc = mind.toss?.spinning ? discOf(round, seat) : undefined;
  if (!disc?.orbiting || mind.toss!.swooped === disc.turnAt || target === undefined || !round.players[seat].grounded) return;
  mind.toss!.swooped = disc.turnAt;
  const goal = sights[0][target].position;
  const reach = distance(goal, round.players[seat].position);
  if (reach < 180 || reach > 560 || roll(mind) > skill.tricks * style.likes.orbit) return;
  const move = swingBy(round, mind, goal);
  if (!move) return;
  mind.run = begin(move, mind);
  mind.hopeful = true;
  mind.saving = false;
  // It is in the middle of something: no second thoughts before it is through.
  mind.planAt = round.tick + 40;
}

/** Carry on with the jump, swing or save in progress. Undefined once it is over. */
function follow(round: Round, mind: Mind, self: Player): Input | undefined {
  const run = mind.run!;
  const done = run.age > (run.move.jumps.at(-1) ?? 0) + 2 && self.grounded && run.rope !== 'out' && run.fired;
  if (done || run.age > (run.rope === 'out' ? 600 : 110)) {
    mind.run = undefined;
    mind.saving = false;
    return undefined;
  }
  if (round.tick >= mind.planAt && !self.grounded) {
    // Is this still going to work? Floors break, rivals push.
    mind.planAt = round.tick + 6 + mind.skill.reaction;
    if (!mind.hopeful || rehearse(round, mind.seat, run, mind.skill.turn).end !== 'landed') {
      rescue(round, mind, run.rope === 'out' && self.hook.phase === 'attached');
    }
  }
  const current = mind.run!;
  const busy = current.rope === 'ready' || !current.fired;
  if (busy) current.angle = mind.angle;
  const input = perform(round, self, current, mind.skill.turn);
  if (busy) {
    mind.angle = current.angle;
    return input;
  }
  const free = current.rope === 'done' && !mind.saving;
  const { aim, fire, hook } = fight(round, mind, free);
  // Fighting in mid-save is for the steady-handed.
  return { ...input, aim, hook: input.hook || hook || free && throwing(round, mind, self), fire: fire && (!mind.saving || mind.skill.tricks > 0.4) };
}

/** The middle of the nearest floor, seen from the air. */
function homeward(round: Round, { position }: Player): number {
  let best = WIDTH / 2;
  let cost = Infinity;
  for (const floor of floorsOf(round)) {
    const x = inside(floor, position.x);
    const far = Math.abs(x - position.x) + Math.max(0, position.y - floor.y) * 2;
    if (far < cost) [best, cost] = [x, far];
  }
  return best;
}

/** Whether steering alone no longer brings this body back to a floor. */
function falling(round: Round, mind: Mind): boolean {
  const { position, velocity } = round.players[mind.seat];
  const under = floorUnder(round, position);
  if (under) {
    const { gravity } = physicsAt(round, position).move;
    const fall = (Math.sqrt(Math.max(0, velocity.y ** 2 + 2 * gravity * under.gap)) - velocity.y) / gravity;
    const x = position.x + (velocity.x - (under.block.velocity?.x ?? 0)) * fall * 0.7;
    if (x > 0 && x < WIDTH && floorUnder(round, { x, y: position.y })) return false;
  }
  mind.planAt = round.tick + 4;
  const run = begin({ to: homeward(round, round.players[mind.seat]), jumps: [] }, mind);
  if (rehearse(round, mind.seat, run, mind.skill.turn).end !== 'landed') return true;
  mind.run = run;
  mind.hopeful = true;
  mind.saving = false;
  return false;
}

/** Walking, hopping and changing floors. */
function roam(round: Round, mind: Mind, self: Player): Pick<Input, 'move' | 'jump'> {
  const { skill } = mind;
  const here = floorAt(round, self.position);
  if (mind.spot && here?.velocity) mind.spot.x += here.velocity.x / 60;
  if (!mind.camp || distance(mind.camp.spot, self.position) > 60) mind.camp = { spot: { ...self.position }, since: round.tick };
  if (!here || !self.grounded) {
    const under = floorUnder(round, self.position);
    const floor = under && floorsOf(round).find(({ y, left, right }) => y === under.y && self.position.x > left - 14 && self.position.x < right + 14);
    return { move: steer(self, floor ? inside(floor, mind.spot?.x ?? self.position.x, 40) : homeward(round, self)), jump: false };
  }

  const threat = threatTo(round, mind);
  if (threat) {
    mind.dodgeWay = threat.way;
    mind.dodgeUntil = round.tick + 14;
  }
  if (round.tick < mind.dodgeUntil) {
    return { move: guard(round, self, here, mind.dodgeWay), jump: !!threat?.jump && !self.previousJump };
  }

  const step = footwork(round, mind);
  if (step) return { move: guard(round, self, here, step.move), jump: step.jump };

  // A crossing that failed here can work once gravity changes.
  const from = `${nameOf(here)},${physicsAt(round, self.position).move.gravity}`;
  if (from !== mind.barredFrom) {
    mind.barredFrom = from;
    mind.barred.clear();
  }
  if (!mind.spot || round.tick >= mind.spotUntil) {
    mind.spot = chooseSpot(round, mind);
    const chase = round.bomb?.holder === mind.seat || preyOf(round, mind);
    mind.spotUntil = round.tick + (chase ? 12 : skill.think * (0.7 + roll(mind) * 0.8));
  }
  if (round.bomb?.holder === mind.seat && mind.target !== undefined) {
    const prey = round.players[mind.target];
    if (prey && !prey.out) {
      const dx = prey.position.x - self.position.x;
      const dy = prey.position.y - self.position.y;
      if (Math.abs(dx) < 360 && Math.abs(dy) < 160) {
        const jumpUp = dy < -40 && !self.previousJump;
        return { move: guard(round, self, here, Math.sign(dx) || 1), jump: jumpUp };
      }
    }
  }
  if (!mind.spot) return { move: 0, jump: false };
  const { spot } = mind;
  const goal = floorsOf(round).find(({ left, right, y }) => Math.abs(y - 14 - spot.y) < 4 && spot.x >= left - 1 && spot.x <= right + 1);
  if (!goal) mind.spotUntil = 0;
  if (self.weapon === 'boomerang' && goal && self.hand) {
    // Bamboo in the way is no wall.
    const pole = poleAhead(round, self, Math.sign(spot.x - self.position.x));
    if (pole) {
      tossOf(mind).carve = pole;
      return { move: 0, jump: false };
    }
  }
  if (!goal || goal === here) {
    // On a small island, straight up is still safe.
    const hop = round.tick >= mind.hopAt
      && (here.right - here.left < 200 ? Math.abs(self.velocity.x) < 40 : Math.min(self.position.x - here.left, here.right - self.position.x) > 90);
    if (hop) mind.hopAt = round.tick + 50 + roll(mind) * 200;
    return { move: guard(round, self, here, steer(self, goal ? inside(here, spot.x, 26) : self.position.x)), jump: hop && !self.previousJump };
  }

  if (mind.barred.has(nameOf(goal))) {
    mind.spotUntil = 0;
    return { move: 0, jump: false };
  }
  // Too far for any chain of hops: one big swing may still do it.
  const next = wayTo(round, here, goal, mind.barred) ?? goal;
  // With floor all the way under the edge, the way down is over it.
  const down = round.paint || next.left < here.right && next.right > here.left ? wayDown(here, next, self.position.x) : 0;
  if (down) return { move: down, jump: false };
  const takeoff = takeoffFor(here, next, self.position.x);
  const far = Math.abs(takeoff - self.position.x);
  if (round.tick >= mind.planAt && far < 150 && !self.previousJump) {
    mind.planAt = round.tick + 10;
    // Right at the edge with no way over: any other floor is a new start.
    const move = crossing(round, mind, here, next, spot.x, far < 30);
    if (move) {
      mind.run = begin(move, mind);
      mind.hopeful = true;
      mind.saving = false;
      // Whatever it lands on, it stays a while.
      mind.spotUntil = Math.max(mind.spotUntil, round.tick + 60);
    } else if (far < 30) {
      mind.barred.add(nameOf(next));
      mind.spotUntil = 0;
    }
  }
  return { move: guard(round, self, here, steer(self, takeoff)), jump: false };
}

/** Where to jump from: the near edge, or beside a floor overhead so as not to bump into it. */
function takeoffFor(here: Floor, goal: Floor, x: number): number {
  if (goal.y >= here.y || goal.left > here.right || goal.right < here.left) return inside(here, inside(goal, x), 18);
  const sides = [goal.left - 34, goal.right + 34].filter(side => side > here.left + 14 && side < here.right - 14);
  return sides.sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0] ?? inside(here, x, 18);
}

/** Do not walk off this floor, unless there is another one underneath. */
function guard(round: Round, { position, velocity }: Player, here: Floor, move: number): number {
  const way = Math.sign(move);
  const ahead = position.x + way * (6 + Math.max(0, velocity.x * way) * 0.045);
  if (!way || (ahead > here.left && ahead < here.right)) return move;
  const below = floorUnder(round, { x: position.x + way * 45, y: position.y });
  return below && below.y - here.y < 300 ? move : 0;
}
