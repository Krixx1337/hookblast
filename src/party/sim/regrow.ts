import { sendHome } from './hazards/timber';
import type { State } from './state';
import { mendBlock, refreshTerrain } from './terrain';
import { BODY_RADIUS } from './tuning';

/** Where the rules say so, broken floor comes back after a while. */
export function stepRegrow(round: State): void {
  const { regrow } = round.rules;
  if (!regrow) return;
  for (const block of round.blocks) {
    if (block.broken && !round.regrow.some(entry => entry.block === block.id)) round.regrow.push({ block: block.id, at: round.tick + regrow });
  }
  round.regrow = round.regrow.filter(entry => {
    if (round.tick < entry.at) return true;
    const block = round.blocks.find(({ id }) => id === entry.block)!;
    sendHome(round, block);
    // Never around somebody.
    if (round.players.some(({ position: { x, y } }) => x > block.x - BODY_RADIUS && x < block.x + block.width + BODY_RADIUS
      && y > block.y - BODY_RADIUS && y < block.y + block.height + BODY_RADIUS)) return true;
    mendBlock(block);
    refreshTerrain(round);
    return false;
  });
}
