import type { Input, Round, Seat } from '../sim/types';
import { stayDry } from './dry';
import { playFuse } from './fuse';
import { mindOf, notice } from './mind';
import { viewOf } from './scene';
import { playVolley } from './volley';

/** What a bot presses this tick. Same setup and inputs, same answer. */
export function think(round: Round, seat: Seat): Input {
  const mind = mindOf(round, seat);
  notice(round, mind);
  if (round.setup.event === 'fuse') return mind.last = playFuse(round, mind);
  return mind.last = round.ball ? playVolley(round, mind) : stayDry(viewOf(round), mind);
}
