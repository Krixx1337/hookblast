import { describe, expect, it } from 'vitest';
import { TILE, type HeistEvent } from '@hookblast/momentum';
import { cuesFor, renderSound, RoomAudio, SYNTH_SOUNDS, voiceToDrop } from './audio';

const CTX = { speed: 1200, fallSpeed: 800, chainKill: true };
const POS = { x: 100, y: 200 };

describe('renderSound', () => {
  it('renders every procedural synth sound as finite, normalised, click-free PCM', () => {
    for (const name of SYNTH_SOUNDS) {
      const pcm = renderSound(name, 22050);
      expect(pcm.length, `${name} length`).toBeGreaterThan(100);
      let peak = 0;
      for (let i = 0; i < pcm.length; i += 1) {
        expect(Number.isFinite(pcm[i]), `${name}[${i}] finite`).toBe(true);
        peak = Math.max(peak, Math.abs(pcm[i]));
      }
      expect(peak, `${name} normalised peak`).toBeCloseTo(1, 2);
      // Last sample fades to near zero to prevent clicks.
      expect(Math.abs(pcm[pcm.length - 1]), `${name} fade out`).toBeLessThan(0.05);
    }
  });
});

describe('cuesFor', () => {
  const events: readonly HeistEvent[] = [
    { type: 'tiles-broken', position: POS, tiles: [1, 2], was: [TILE.brittle, TILE.brittle], direction: { x: 1, y: 0 }, cause: 'hit' },
    { type: 'tiles-broken', position: POS, tiles: [3], was: [TILE.safe], direction: { x: 1, y: 0 }, cause: 'hit' },
    { type: 'tiles-broken', position: POS, tiles: [4], was: [TILE.steel], direction: { x: 1, y: 0 }, cause: 'collapse' },
    { type: 'tnt-lit', position: POS, tile: 5 },
    { type: 'bounce', position: POS, normal: { x: 0, y: -1 } },
    { type: 'hurt', position: POS, cause: 'spikes', health: 2 },
    { type: 'hurt', position: POS, cause: 'collapse', health: 1 },
    { type: 'heal', position: POS, health: 3 },
    { type: 'pickup', position: POS, kind: 'weapon', weapon: 'shotgun' },
    { type: 'pickup', position: POS, kind: 'heart' },
    { type: 'pickup', position: POS, kind: 'gem' },
    { type: 'loot', position: POS, amount: 75 },
    { type: 'core-grabbed', position: POS },
    { type: 'alarm', position: POS },
    { type: 'exit-open', position: POS },
    { type: 'aim-lock', position: POS, bodyId: 1 },
    { type: 'popper-armed', position: POS, bodyId: 2 },
    { type: 'bolt-fired', position: POS, bodyId: 3 },
    { type: 'bolt-hit', position: POS },
    { type: 'boss-phase', position: POS, phase: 2 },
    { type: 'blink', position: POS, to: { x: 300, y: 200 } },
    { type: 'time-bonus', position: POS, seconds: 5 },
    { type: 'relic', effect: 'lightning', position: POS, to: { x: 200, y: 200 } },
    { type: 'relic', effect: 'second-wind', position: POS },
  ];

  it('produces at least one valid cue for every gameplay HeistEvent', () => {
    for (const event of events) {
      const cues = cuesFor(event, CTX);
      expect(cues.length, event.type).toBeGreaterThan(0);
      for (const cue of cues) {
        expect(cue.volume).toBeGreaterThan(0);
        expect(cue.rate).toBeGreaterThan(0);
      }
    }
  });

  it('distinguishes safe breaks from brittle tile breaks', () => {
    const brittle = cuesFor(
      { type: 'tiles-broken', position: POS, tiles: [1], was: [TILE.brittle], direction: { x: 1, y: 0 }, cause: 'hit' },
      CTX,
    );
    const safe = cuesFor(
      { type: 'tiles-broken', position: POS, tiles: [1], was: [TILE.safe], direction: { x: 1, y: 0 }, cause: 'hit' },
      CTX,
    );
    expect(brittle[0].sample).toBe('tileBreak');
    expect(safe[0].sample).toBe('safeBreak');
  });

  it('returns no SFX cues for finished (handled by music stings)', () => {
    expect(cuesFor({ type: 'finished', position: POS, outcome: 'escaped' }, CTX)).toEqual([]);
  });
});

describe('voiceToDrop', () => {
  it('picks the quietest non-kill voice and never drops kill voices', () => {
    const a = { volume: 0.1, kill: true };
    const b = { volume: 0.5, kill: false };
    const c = { volume: 0.2, kill: false };
    const d = { volume: 0.2, kill: false };
    expect(voiceToDrop([a, b, c, d])).toBe(c);
    expect(voiceToDrop([a])).toBeUndefined();
  });
});

describe('RoomAudio without Web Audio', () => {
  it('stays silent and never throws in Node', () => {
    const audio = new RoomAudio();
    expect(() => {
      audio.unlock();
      audio.setVolumes(0.5, 0.5, 0.5);
      audio.playUi('click');
      audio.play({ type: 'core-grabbed', position: POS }, CTX, POS);
      audio.update(undefined, false);
      audio.musicImpact(0.5);
      audio.musicSting('win');
      audio.stopMusic();
    }).not.toThrow();
  });
});
