import { distance, sub, vec } from '@hookblast/physics';
import { aimAt, floorBelow } from '../sim/queries';
import { WIDTH, type Input, type Round, type Seat } from '../sim/types';
import { think } from '.';
import { coach } from './mind';
import type { Personality } from './personalities';
import { SKILLS, type Skill } from './skill';

/** Rough imitations of people in a human seat, for measuring. */
export type Person = 'idle' | 'weak' | 'decent' | 'thrower' | 'slasher';

/** No taste of its own: fights whoever is close, with a bit of everything. */
const PLAIN: Personality = {
  range: 260, drive: 1, caution: 0.5, crates: 0.6, grabs: 0.4, floorShots: 0.2, rest: 1, blasts: 0.4, likes: { throw: 1, slash: 1, parry: 1, curve: 1, orbit: 1 },
  prey: (_round, self, rival) => Math.max(0, 1 - distance(self.position, rival.position) / 600),
};
/** Know one move of the boomerang and nothing else. */
const THROWER: Personality = { ...PLAIN, likes: { throw: 1, slash: 0, parry: 0, curve: 0, orbit: 0 } };
const SLASHER: Personality = { ...PLAIN, likes: { throw: 0, slash: 1, parry: 0, curve: 0, orbit: 0 } };
const DECENT: Skill = { ...SKILLS.normal, reaction: 13, error: 0.05, rest: 55, misjudge: 0.35 };

/**
 * A beginner: strolls about, jumps now and then, shoots at the nearest rival without leading, and when
 * falling hammers jump and hooks, roughly, at whatever is closest.
 */
function weak(round: Round, seat: Seat): Input {
  const self = round.players[seat];
  const { position: { x, y }, velocity } = self;
  if (round.ball && round.setup.event === 'football') {
    // Runs at the ball from wherever it stands and shoots straight at it.
    const to = sub(round.ball.position, self.position);
    return {
      move: Math.abs(to.x) > 20 ? Math.sign(to.x) : 0, jump: to.y < -90 && Math.abs(to.x) < 160 && round.tick % 25 === 0,
      hook: round.tick % 200 < 40, fire: round.tick % 90 < 3, aim: to,
    };
  }
  if (round.ball) {
    // Runs to where the ball is now, not to where it comes down.
    const left = round.ball.position.x - x;
    const ours = (round.ball.position.x < WIDTH / 2) === (seat < 2);
    return { move: ours && Math.abs(left) > 20 ? Math.sign(left) : 0, jump: false, hook: false, fire: round.tick % 90 < 3, aim: sub(round.ball.position, self.position) };
  }
  const noise = Math.sin(round.tick * 0.05 + round.setup.seed) * 0.12;
  const nearest = <T>(all: T[], cost: (one: T) => number) => all.sort((a, b) => cost(a) - cost(b))[0];
  if (!self.out && !floorBelow(round, self.position)) {
    const hold = nearest(round.blocks.filter(block => !block.broken && block.y + block.height < y + 60), block => Math.hypot(block.x - x, block.y - y));
    return {
      move: Math.sign(WIDTH / 2 - x), jump: velocity.y > 150 && !self.previousJump && round.tick % 9 === 0, fire: false,
      // Holds on for a second or two, then lets go to try something else.
      hook: self.hook.phase !== 'retracting' && round.tick % 110 > 30,
      aim: hold ? sub(vec(hold.x + hold.width / 2 + noise * 300, hold.y + hold.height / 2), self.position) : vec(0, -1),
    };
  }
  const target = nearest(round.players.filter(player => player !== self && !player.out && !player.caught), player => distance(player.position, self.position));
  const aim = target ? (self.weapon !== 'laser' && aimAt(round, self.position, target.position)) || sub(target.position, self.position) : vec(1, 0);
  const angle = Math.atan2(aim.y, aim.x) + noise;
  const beat = (round.tick + round.setup.seed * 37) % 220;
  const move = beat < 80 ? 1 : beat > 110 && beat < 190 ? -1 : 0;
  const edge = !floorBelow(round, { x: x + move * 45, y });
  return {
    move: edge ? 0 : move, jump: beat === 60 || beat === 150, hook: false, fire: self.weapon === 'boomerang' ? round.tick % 90 < 30 : round.tick % 70 < 3, aim: vec(Math.cos(angle), Math.sin(angle)),
  };
}

export function imitate(person: Person, round: Round, seat: Seat): Input | undefined {
  if (person === 'idle') return undefined;
  if (person === 'weak') return weak(round, seat);
  if (round.tick === round.startsAt + 1) coach(round, seat, DECENT, { thrower: THROWER, slasher: SLASHER, decent: PLAIN }[person]);
  return think(round, seat);
}
