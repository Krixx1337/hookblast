import type { State } from '../state';
import { loosenHooks, mendBlock } from '../terrain';
import { DT, TICK_RATE } from '../tuning';

/**
 * Rafts that drift off one side of the map and come back whole on the other. All of a raft goes at once, broken planks
 * included, and only when it is too far out to be seen: whatever is solid can be seen until then.
 */
export function stepDrift(round: State): void {
  const played = Math.max(0, round.tick - round.startsAt) / TICK_RATE;
  /** Rafts that go back now, or don't. The first block of each decides for the rest, or the last digit could tear it apart. */
  const back = new Map<number, boolean>();
  const mended: number[] = [];
  for (const block of round.blocks) {
    const { drift, velocity } = block;
    if (!drift || !velocity) continue;
    const { raft, at, length, lap, past, rush } = drift;
    const direction = Math.sign(velocity.x);
    if (rush && played > 0 && played * rush.gain < rush.most) velocity.x += direction * rush.gain * DT;
    if (!back.has(raft)) {
      const left = block.x - at + velocity.x * DT;
      back.set(raft, direction > 0 ? left >= round.size.width + past : left + length <= -past);
    }
    if (!back.get(raft)) continue;
    block.x -= direction * lap;
    mendBlock(block);
    mended.push(block.id);
  }
  if (!mended.length) return;
  loosenHooks(round, mended);
  round.regrow = round.regrow.filter(({ block }) => !mended.includes(block));
}
