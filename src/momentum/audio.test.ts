import { describe, expect, it } from 'vitest';
import { cuesFor, voiceToDrop } from './audio';

const at = { x: 0, y: 0 };
const context = { speed: 0, fallSpeed: 0, chainKill: false };

describe('cuesFor', () => {
  it('hits harder at higher speed', () => {
    const impact = (speed: number) => cuesFor({ type: 'impact', position: at, bodyId: 1, speed, damage: 10 }, context)[0];
    expect(impact(2000).volume).toBeGreaterThan(impact(600).volume);
    expect(impact(2000).rate).toBeLessThan(impact(600).rate);
    const land = (fallSpeed: number) => cuesFor({ type: 'land', position: at }, { ...context, fallSpeed })[0];
    expect(land(1500).volume).toBeGreaterThan(land(500).volume);
  });

  it("rings higher along a chain, and only for kills that count", () => {
    const kill = (chain: number, chainKill: boolean) =>
      cuesFor({ type: 'kill', position: at, bodyId: 1, kind: 'drone', source: 'slam', speed: 1200, chain }, { ...context, chainKill });
    expect(kill(5, true)[1].rate).toBeGreaterThan(kill(1, true)[1].rate);
    expect(kill(5, false)).toHaveLength(1);
  });
});

describe('voiceToDrop', () => {
  it('drops the quietest sound, oldest first, and never a kill', () => {
    const kill = { volume: 0.1, kill: true };
    const loud = { volume: 0.8, kill: false };
    const older = { volume: 0.3, kill: false };
    const newer = { volume: 0.3, kill: false };
    expect(voiceToDrop([kill, loud, older, newer])).toBe(older);
    expect(voiceToDrop([kill])).toBeUndefined();
  });
});
