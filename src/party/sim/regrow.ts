import { sendHome } from './hazards/timber';
import { emit, type State } from './state';
import { mendBlock, refreshTerrain } from './terrain';
import { BODY_RADIUS, REGROW_TICKS } from './tuning';

/** Where the rules say so, broken floor comes back after a while. An outline shows where, some time before it is solid. */
export function stepRegrow(round: State): void {
  const { regrow } = round.rules;
  if (!regrow) return;
  for (const block of round.blocks) {
    if (block.broken && !round.regrow.some(entry => entry.block === block.id)) round.regrow.push({ block: block.id, at: round.tick + regrow });
  }
  const growing: number[] = [];
  let mended = false;
  round.regrow = round.regrow.filter(entry => {
    if (round.tick < entry.at - REGROW_TICKS) return true;
    const block = round.blocks.find(({ id }) => id === entry.block)!;
    if (block.growAt === undefined) {
      sendHome(round, block);
      block.growAt = entry.at;
      if (round.tick < entry.at) growing.push(block.id);
    }
    if (round.tick < entry.at) return true;
    // Never around somebody.
    if (round.players.some(({ position: { x, y } }) => x > block.x - BODY_RADIUS && x < block.x + block.width + BODY_RADIUS
      && y > block.y - BODY_RADIUS && y < block.y + block.height + BODY_RADIUS)) return true;
    mendBlock(block);
    mended = true;
    return false;
  });
  if (growing.length) emit(round, { type: 'regrow', blocks: growing });
  if (mended) refreshTerrain(round);
}
