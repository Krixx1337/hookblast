import { weightOf, type Pool } from './rules';
import { random } from './state';

/** One of the pool by weight, or of the part in `among`. A pool of one leaves nothing to chance, so it takes no random number. */
export function draw(round: { random: number }, pool: Pool, among = pool): Pool[number] {
  if (pool.length === 1) return pool[0];
  let ticket = random(round) * among.reduce((sum, choice) => sum + weightOf(choice), 0);
  return among.find(choice => (ticket -= weightOf(choice)) < 0) ?? among[among.length - 1];
}
