import { inSight, traceBeam } from '../sim/beam';
import type { Body } from '../sim/state';
import type { Input, Round } from '../sim/types';
import { stayDry } from './dry';
import { roll, type Mind } from './mind';
import { choosePrey, snipe, snipeOf } from './snipe';
import { floorAt } from './survey';

/** zCatch, for one tick. Getting about is the same as in Last One Dry; the laser and the dodging are not. */
export function hunt(round: Round, mind: Mind): Input {
  const self = round.players[mind.seat] as Body;
  if (self.caught) return { move: 0, jump: false, hook: false, fire: false, aim: self.aim };
  choosePrey(round, mind);
  const other = self.holding ?? self.heldBy;
  if (other !== undefined) {
    mind.target = other;
    mind.run = undefined;
    const away = Math.sign(self.position.x - round.players[other].position.x) || 1;
    return { ...snipe(round, mind), move: away, jump: !self.previousJump && roll(mind) < 0.05, hook: self.holding !== undefined && round.tick - self.grabbedAt < 50 };
  }
  const input = stayDry(round, mind);
  if (mind.run) return input;
  const down = wayDown(round, mind);
  if (down) {
    input.move = down;
    input.jump = false;
  }
  watchOut(round, mind);
  if (round.tick >= mind.dodgeUntil) return input;
  return { ...input, move: mind.dodgeWay, jump: self.grounded && !self.previousJump && mind.dodgeUntil - round.tick > 12 };
}

/** Nothing down there but floor, so for a lower spot it just walks off the edge nearest to it. */
function wayDown(round: Round, mind: Mind): number {
  const { spot } = mind;
  const { position, grounded } = round.players[mind.seat];
  const here = grounded && floorAt(round, position);
  if (!here || !spot || spot.y - position.y < 60) return 0;
  const edges = [{ x: here.left, way: -1 }, { x: here.right, way: 1 }]
    .filter(({ x, way }) => inSight(round, { x: x - way * 5, y: position.y }, { x: x + way * 40, y: position.y }))
    .sort((a, b) => Math.abs(a.x - spot.x) - Math.abs(b.x - spot.x));
  if (!edges.length) return 0;
  mind.spotUntil = Math.max(mind.spotUntil, round.tick + 15);
  return edges[0].way;
}

/** Somebody's sight rests on me: change direction, if I notice in time. */
function watchOut(round: Round, mind: Mind): void {
  const state = snipeOf(mind);
  const { skill, seat } = mind;
  const self = round.players[seat];
  const marked = round.players.some(rival => rival.seat !== seat && !rival.caught && !rival.cooldown && traceBeam(round, rival.seat, rival.aim).hit === seat);
  state.marked = marked ? state.marked + 1 : 0;
  if (state.marked !== skill.reaction || roll(mind) > 0.05 + skill.tricks * 0.5) return;
  mind.dodgeWay = Math.abs(self.velocity.x) > 60 ? -Math.sign(self.velocity.x) : roll(mind) < 0.5 ? 1 : -1;
  mind.dodgeUntil = round.tick + 18;
}
