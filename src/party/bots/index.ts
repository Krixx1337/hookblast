import { distance, sub, vec } from '@hookblast/physics';
import { aimAt, floorBelow } from '../sim/queries';
import type { Input, Round, Seat } from '../sim/types';

/** Stand-in until the real bots arrive: walk at the nearest rival, shoot, and hook home when falling. */
export function think(round: Round, seat: Seat): Input {
  const self = round.players[seat];
  const { x, y } = self.position;
  const rivals = round.players.filter(player => player !== self && !player.out);
  const target = rivals.sort((a, b) => distance(a.position, self.position) - distance(b.position, self.position))[0];
  if (!self.out && !floorBelow(round, self.position)) {
    const holds = round.blocks.filter(block => !block.broken && block.y + block.height < y + 60);
    const hold = holds.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    const jump = self.velocity.y > 150 && !self.previousJump;
    return {
      move: Math.sign(640 - x), jump, fire: false, hook: self.hook.phase !== 'retracting',
      aim: hold ? sub(vec(hold.x + hold.width / 2, hold.y + hold.height / 2), self.position) : vec(0, -1),
    };
  }
  const aim = target ? aimAt(self.position, target.position) ?? sub(target.position, self.position) : vec(1, 0);
  const beat = (round.tick + seat * 37) % 200;
  return { move: beat < 100 ? 1 : -1, jump: beat === 60 || beat === 80, hook: beat > 170, fire: beat % 13 === 0, aim };
}
