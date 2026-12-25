import { isFrozen } from '../sim/ice';
import type { Input, Round, Seat } from '../sim/types';
import { stayDry } from './dry';
import { playFootball, walkBack } from './football';
import { chase, hunt } from './hunt';
import { mindOf, notice } from './mind';
import { viewOf } from './scene';
import { heaving } from './spear';
import { playVolley } from './volley';

/** What a bot presses this tick. Same setup and inputs, same answer. */
export function think(round: Round, seat: Seat): Input {
  const input = decide(round, seat);
  const mind = mindOf(round, seat);
  // Swings, saves and scares lift a bot's finger. With a boomerang or a spear wound up that would throw it, and with one circling fling it.
  const { charge, out, hand, weapon } = round.players[seat];
  const holds = weapon === 'spear' ? charge !== undefined && heaving(mind) : charge !== undefined ? mind.toss?.winding : hand === 0 && mind.toss?.spinning && mind.last.fire;
  return mind.last = !out && holds ? { ...input, fire: true } : input;
}

function decide(round: Round, seat: Seat): Input {
  const mind = mindOf(round, seat);
  notice(round, mind);
  if (isFrozen(round.players[seat])) {
    mind.run = undefined;
    return { ...mind.last, move: 0, jump: false, hook: false, fire: false };
  }
  if (round.setup.event === 'football' && !round.ball) return walkBack(round, mind);
  if (round.ball) return (round.setup.event === 'football' ? playFootball : playVolley)(round, mind);
  if (round.rules.strike === 'catch') return (round.players[seat].weapon === 'laser' ? hunt : chase)(viewOf(round), mind);
  return stayDry(viewOf(round), mind);
}
