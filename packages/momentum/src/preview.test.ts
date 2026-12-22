import { describe, expect, it } from 'vitest';
import { find, FLOOR, flatRoom, IDLE, settled } from './test-support';
import type { Vec2 } from './types';

/** Player and targets all rest on or inside solids, so nothing moves between preview and launch. */
const room = () => settled(flatRoom({
  blocks: [{ x: -400, y: FLOOR - 300, width: 64, height: 200 }, { x: 60, y: FLOOR - 420, width: 64, height: 32 }],
  crateSpawns: [{ x: 300, y: FLOOR - 14 }, { x: -200, y: FLOOR - 14 }],
}));

describe('previewHook', () => {
  it.each([false, true])('agrees with a real launch all the way round (aim assist %s)', (aimAssist) => {
    const seen = { terrain: 0, body: 0, miss: 0 };
    for (let degrees = 0; degrees < 360; degrees += 3) {
      const angle = degrees * Math.PI / 180;
      const aim: Vec2 = { x: Math.cos(angle) * 7, y: Math.sin(angle) * 7 };
      const world = room();
      const before = JSON.stringify(world);
      const preview = world.previewHook(aim, aimAssist);
      expect(JSON.stringify(world)).toBe(before);

      let done = false;
      while (!done) {
        const events = world.step({ ...IDLE, aim, aimAssist, hook: true });
        const attach = find(events, 'hook-attach');
        if (attach) {
          expect(preview?.bodyId, `${degrees} degrees`).toBe(attach.bodyId);
          expect(preview?.position.x).toBeCloseTo(attach.position.x, 3);
          expect(preview?.position.y).toBeCloseTo(attach.position.y, 3);
          seen[attach.bodyId === undefined ? 'terrain' : 'body'] += 1;
          done = true;
        } else if (find(events, 'hook-miss')) {
          expect(preview, `${degrees} degrees`).toBeUndefined();
          seen.miss += 1;
          done = true;
        }
      }
    }
    expect(Math.min(seen.terrain, seen.body, seen.miss)).toBeGreaterThan(2);
  });
});
