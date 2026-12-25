import type { Vec2 } from '@hookblast/physics';
import type { Round } from '../sim/types';

/** Further than anything moves in a step, so it was a respawn or a wrap-around, not movement. */
export const TELEPORT = 90;

type Snapshot = Map<string, Vec2>;

function snapshot(round: Round, into: Snapshot): void {
  into.clear();
  const keep = (key: string, { x, y }: Vec2) => into.set(key, { x, y });
  for (const p of round.players) {
    keep('p' + p.seat, p.position);
    if (p.hook.phase !== 'idle') keep('h' + p.seat, p.hook.position);
  }
  for (const b of round.blocks) if (b.velocity || b.pivot || b.load !== undefined) keep('b' + b.id, b);
  for (const s of round.shots) keep('s' + s.id, s.position);
  for (const c of round.crates) keep('c' + c.id, c.position);
  for (const m of round.meteors ?? []) keep('m' + m.id, m);
  if (round.ball) keep('ball', round.ball.position);
}

/** Remembers where everything was one step ago, so drawing can blend between two steps. */
export class History {
  private before: Snapshot = new Map();
  private now: Snapshot = new Map();

  start(round: Round): void {
    snapshot(round, this.now);
    snapshot(round, this.before);
  }

  observe(round: Round): void {
    [this.before, this.now] = [this.now, this.before];
    snapshot(round, this.now);
  }

  at(key: string, current: Vec2, alpha: number, out: Vec2): Vec2 {
    const from = this.before.get(key);
    const blend = from && Math.abs(current.x - from.x) + Math.abs(current.y - from.y) < TELEPORT ? 1 - alpha : 0;
    out.x = from && blend ? current.x + (from.x - current.x) * blend : current.x;
    out.y = from && blend ? current.y + (from.y - current.y) * blend : current.y;
    return out;
  }
}
