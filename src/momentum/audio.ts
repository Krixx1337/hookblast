import { TILE, type HeistEvent, type HeistWorld, type Vec2 } from '@hookblast/momentum';
import { calculateSpatialMix } from '../game/AudioSystem';
import { CALM, MusicPlayer, type Mood } from './shell/music/player';
import type { Song } from './shell/music/songs';
import { weaponLook } from './weapons';

/** Recorded OGG takes in `/audio/`. Kept alongside procedural synths for punchy core verbs. */
const RECORDINGS = {
  launcher: ['launcher-fire', 3],
  explosion: ['explosion', 3],
  hook: ['hook-attach', 3],
  groundJump: ['ground-jump', 4],
  airJump: ['air-jump', 3],
  hit: ['player-hit', 3],
  death: ['death', 4],
  confirm: ['confirm', 3],
  respawn: ['respawn', 3],
} as const satisfies Record<string, readonly [string, number]>;

type RecordingName = keyof typeof RECORDINGS;

export const SYNTH_SOUNDS = [
  'tileBreak', 'safeBreak', 'tntFuse', 'bouncer', 'hurt', 'heal', 'loot', 'pickup',
  'coreGrab', 'alarm', 'exitOpen', 'aimLock', 'popperArm', 'boltFire', 'boltHit',
  'bossPhase', 'blink', 'timeBonus', 'relicProc',
  'menuHover', 'menuClick', 'menuBuy', 'menuReroll', 'menuBack', 'gradeStamp', 'countTick',
] as const;
export type SynthName = (typeof SYNTH_SOUNDS)[number];
export type SampleName = RecordingName | SynthName;

export type UiSound = 'hover' | 'click' | 'buy' | 'reroll' | 'back' | 'grade' | 'tick';

export interface Cue {
  sample: SampleName;
  volume: number;
  rate: number;
  /** Follows the event's position. Off for anything that is about the player. */
  spatial?: boolean;
  /** Fades out after this many seconds, so rapid sounds don't pile up. */
  length?: number;
  /** Starts this many seconds late. */
  delay?: number;
  /** Fewest seconds between two of these. */
  gap?: number;
}

export interface CueContext {
  /** Player speed just before the tick. */
  speed: number;
  /** Downward speed just before the tick. */
  fallSpeed: number;
  /** The kill counts for the chain. Breaking a crate doesn't. */
  chainKill: boolean;
}

const TAU = Math.PI * 2;
const fall = (t: number, speed: number): number => Math.exp(-t * speed);

interface SynthRecipe {
  seconds: number;
  at(t: number, noise: number, bright: number): number;
}

const chord = (t: number, freqs: readonly number[]): number =>
  freqs.reduce((sum, f) => sum + Math.sin(TAU * f * t), 0) / freqs.length;

const SYNTH_RECIPES: Readonly<Record<SynthName, SynthRecipe>> = {
  tileBreak: {
    seconds: 0.24,
    at: (t, noise, bright) =>
      Math.tanh(1.6 * (0.65 * noise + 0.45 * bright) * fall(t, 18) + 0.5 * Math.sin(TAU * (120 * t - 28 * t * t)) * fall(t, 26)),
  },
  safeBreak: {
    seconds: 0.42,
    at: (t, noise, bright) =>
      Math.tanh(0.8 * noise * fall(t, 20) + 0.55 * bright * fall(t, 12) + 0.7 * chord(t, [680, 1020, 1540, 2040]) * fall(t, 9)),
  },
  tntFuse: {
    seconds: 0.28,
    at: (t, _, bright) =>
      (0.75 * bright * (0.6 + 0.4 * Math.sin(TAU * 42 * t)) + 0.25 * Math.sin(TAU * (900 + 800 * t) * t)) * fall(t, 7),
  },
  bouncer: {
    seconds: 0.34,
    at: (t) => Math.tanh(1.5 * Math.sin(TAU * (150 * t + 380 * t * t * 1.4)) * fall(t, 8)),
  },
  hurt: {
    seconds: 0.34,
    at: (t, noise) =>
      Math.tanh(1.8 * (Math.sin(TAU * (140 * t - 90 * t * t)) + 0.45 * Math.sign(Math.sin(TAU * 82 * t)) + 0.4 * noise) * fall(t, 11)),
  },
  heal: {
    seconds: 0.42,
    at: (t) => {
      const f = t < 0.12 ? 523.25 : 783.99;
      return (0.65 * Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2 * t)) * Math.min(1, t * 80) * fall(t, 6);
    },
  },
  loot: {
    seconds: 0.16,
    at: (t) => (0.7 * Math.sin(TAU * 1318.5 * t) + 0.4 * Math.sin(TAU * 1975.5 * t)) * Math.min(1, t * 180) * fall(t, 24),
  },
  pickup: {
    seconds: 0.36,
    at: (t) => {
      const note = t < 0.08 ? 440 : t < 0.16 ? 554.37 : 659.25;
      return (0.7 * Math.sin(TAU * note * t) + 0.3 * Math.sin(TAU * note * 1.5 * t)) * fall(t, 7);
    },
  },
  coreGrab: {
    seconds: 0.95,
    at: (t, noise, bright) => {
      const sweep = Math.sin(TAU * (85 * t + 420 * (1 - fall(t, 3.5))));
      const ring = chord(t, [220, 329.63, 440, 659.25, 880]) * Math.min(1, t * 12);
      return Math.tanh(1.4 * (0.7 * sweep * fall(t, 3.2) + 0.55 * ring * fall(t, 2.8) + (0.4 * noise + 0.3 * bright) * fall(t, 10)));
    },
  },
  alarm: {
    seconds: 0.48,
    at: (t) => {
      const pulse = (t % 0.24) < 0.16 ? 1 : 0.1;
      const freq = (t % 0.24) < 0.08 ? 880 : 660;
      return 0.7 * pulse * Math.tanh(2.2 * Math.sin(TAU * freq * t)) * fall(t, 2.5);
    },
  },
  exitOpen: {
    seconds: 0.55,
    at: (t, noise) =>
      Math.tanh(0.8 * noise * fall(t, 16) + 0.75 * chord(t, [261.63, 329.63, 392, 523.25]) * Math.min(1, t * 24) * fall(t, 4.5)),
  },
  aimLock: {
    seconds: 0.18,
    at: (t) => (0.8 * Math.sin(TAU * (1200 + 900 * t) * t) + 0.25 * Math.sign(Math.sin(TAU * 1200 * t))) * fall(t, 18),
  },
  popperArm: {
    seconds: 0.24,
    at: (t) => Math.sin(TAU * (520 * t + 1800 * t * t)) * (0.7 + 0.3 * Math.sin(TAU * 36 * t)) * fall(t, 9),
  },
  boltFire: {
    seconds: 0.18,
    at: (t, _, bright) =>
      Math.tanh(1.5 * Math.sin(TAU * (980 * t - 2100 * t * t)) * fall(t, 18) + 0.35 * bright * fall(t, 35)),
  },
  boltHit: {
    seconds: 0.15,
    at: (t, noise, bright) => (0.5 * bright + 0.35 * noise + 0.4 * Math.sin(TAU * 420 * t)) * fall(t, 28),
  },
  bossPhase: {
    seconds: 0.85,
    at: (t, noise) => {
      const brass = Math.tanh(2.4 * (Math.sin(TAU * 98 * t) + 0.5 * Math.sin(TAU * 147 * t) + 0.35 * Math.sin(TAU * 196 * t)));
      return (0.75 * brass + 0.25 * noise * fall(t, 6)) * Math.min(1, t * 20) * fall(t, 2.4);
    },
  },
  blink: {
    seconds: 0.22,
    at: (t, _, bright) =>
      (0.65 * Math.sin(TAU * (1800 * t - 3600 * t * t)) + 0.45 * bright) * fall(t, 16),
  },
  timeBonus: {
    seconds: 0.22,
    at: (t) => {
      const f = t < 0.08 ? 880 : 1318.5;
      return 0.8 * Math.sin(TAU * f * t) * Math.min(1, t * 140) * fall(t, 14);
    },
  },
  relicProc: {
    seconds: 0.24,
    at: (t, _, bright) => (0.65 * chord(t, [740, 1110, 1480]) + 0.3 * bright) * fall(t, 14),
  },
  menuHover: {
    seconds: 0.055,
    at: (t) => 0.7 * Math.sin(TAU * 880 * t) * Math.min(1, t * 300) * fall(t, 75),
  },
  menuClick: {
    seconds: 0.08,
    at: (t, noise) => (0.65 * Math.sin(TAU * 520 * t) + 0.3 * Math.sin(TAU * 1040 * t) + 0.2 * noise * fall(t, 120)) * fall(t, 45),
  },
  menuBuy: {
    seconds: 0.32,
    at: (t) => {
      const f = t < 0.09 ? 987.77 : 1318.51;
      return (0.7 * Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2 * t)) * Math.min(1, t * 180) * fall(t, 9);
    },
  },
  menuReroll: {
    seconds: 0.26,
    at: (t, _, bright) => {
      const tick = fall(t % 0.055, 70);
      return (0.55 * bright + 0.45 * Math.sin(TAU * (600 + 1600 * t) * t)) * tick * fall(t, 4);
    },
  },
  menuBack: {
    seconds: 0.09,
    at: (t) => 0.7 * Math.sin(TAU * (460 * t - 900 * t * t)) * fall(t, 42),
  },
  gradeStamp: {
    seconds: 0.34,
    at: (t, noise) =>
      Math.tanh(1.8 * Math.sin(TAU * (160 * t - 120 * t * t)) * fall(t, 14) + 0.5 * noise * fall(t, 40) + 0.35 * chord(t, [440, 659.25]) * fall(t, 8)),
  },
  countTick: {
    seconds: 0.04,
    at: (t) => 0.6 * Math.sin(TAU * 1120 * t) * fall(t, 90),
  },
};

/** Pure procedural synthesiser, tested without a browser. Normalised to [-1, 1] with click-free fade. */
export function renderSound(name: SynthName, sampleRate: number): Float32Array<ArrayBuffer> {
  const { seconds, at } = SYNTH_RECIPES[name];
  const length = Math.max(1, Math.ceil(seconds * sampleRate));
  const samples = new Float32Array(length);
  let seed = 0x51a7 + SYNTH_SOUNDS.indexOf(name) * 6271;
  let slow = 0;
  let prev = 0;
  const fadeSamples = Math.max(1, sampleRate * 0.015);
  for (let i = 0; i < length; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const noise = seed / 0x80000000;
    slow += (noise - slow) * 0.42;
    const high = noise - slow;
    const bright = high - prev * 0.5;
    prev = high;
    const env = Math.min(1, (length - 1 - i) / fadeSamples);
    samples[i] = at(i / sampleRate, noise, bright) * env;
  }
  let peak = 0;
  for (let i = 0; i < length; i += 1) peak = Math.max(peak, Math.abs(samples[i]));
  if (peak > 1e-6) {
    for (let i = 0; i < length; i += 1) samples[i] /= peak;
  }
  return samples;
}

/** 0..1, so louder and deeper cues follow how fast things were going. */
const strength = (speed: number, low: number, high: number): number => Math.max(0, Math.min(1, (speed - low) / (high - low)));

/** Each heist event's sounds. */
export function cuesFor(event: HeistEvent, context: CueContext): readonly Cue[] {
  switch (event.type) {
    case 'fire': return weaponLook(event.weapon).sounds;
    case 'weapon-switch': return [{ sample: 'hook', volume: 0.2, rate: 1.7, length: 0.12 }];
    case 'trace': return event.bodyId === undefined ? [] : [{ sample: 'hit', volume: 0.16, rate: 1.9, length: 0.08, gap: 0.05, spatial: true }];
    case 'vortex-open': return [{ sample: 'respawn', volume: 0.55, rate: 0.42, spatial: true }];
    case 'vortex-pop': return [
      { sample: 'explosion', volume: 0.5, rate: 0.75, spatial: true }, { sample: 'airJump', volume: 0.5, rate: 0.5, spatial: true },
    ];
    case 'weapons-reloaded': return [
      { sample: 'hook', volume: 0.35, rate: 1.4, length: 0.15 },
      { sample: 'confirm', volume: 0.24, rate: 1.5, delay: 0.05 },
      { sample: 'confirm', volume: 0.26, rate: 2, delay: 0.12 },
    ];
    case 'jump': return [{ sample: 'groundJump', volume: 0.4, rate: 1 }];
    case 'air-jump': return [{ sample: 'airJump', volume: 0.42, rate: 1.05 }];
    case 'land': {
      const force = strength(context.fallSpeed, 250, 1600);
      return force > 0 ? [{ sample: 'groundJump', volume: 0.12 + force * 0.45, rate: 0.8 - force * 0.25 }] : [];
    }
    case 'respawn': return [{ sample: 'respawn', volume: 0.5, rate: 1 }];
    case 'hook-launch': return [{ sample: 'launcher', volume: 0.14, rate: 2 }];
    case 'hook-miss': return [{ sample: 'hook', volume: 0.14, rate: 0.6 }];
    case 'hook-release': return [{ sample: 'airJump', volume: 0.1, rate: 1.7 }];
    case 'hook-attach': return [{ sample: 'hook', volume: 0.45 + strength(context.speed, 400, 2000) * 0.3, rate: event.bodyId === undefined ? 1 : 1.25 }];
    case 'catch': return [{ sample: 'hook', volume: 0.55, rate: 0.75 }, { sample: 'confirm', volume: 0.2, rate: 1.2 }];
    case 'throw': return [{ sample: 'launcher', volume: 0.5, rate: 1.45 }, { sample: 'airJump', volume: 0.4, rate: 0.7 }];
    case 'explosion': return [{ sample: 'explosion', volume: 0.65, rate: 1, spatial: true }];
    case 'impact': {
      const force = strength(event.speed, 300, 2200);
      return [{ sample: 'hit', volume: 0.15 + force * 0.6, rate: 1.25 - force * 0.45, gap: 0.03, spatial: true }];
    }
    case 'kill': {
      const force = strength(event.speed, 700, 2400);
      const crunch: Cue = { sample: 'death', volume: 0.35 + force * 0.45, rate: 1.3 - force * 0.35, spatial: true };
      return context.chainKill
        ? [crunch, { sample: 'confirm', volume: 0.42, rate: 0.8 * 2 ** (Math.min(event.chain, 14) / 12) }]
        : [{ ...crunch, volume: crunch.volume * 0.5 }];
    }
    case 'player-hit': return [{ sample: 'hurt', volume: 0.75, rate: 0.95 }];
    case 'fell': return [{ sample: 'death', volume: 0.6, rate: 0.75 }];
    case 'chain-lost': return event.chain >= 2 ? [{ sample: 'confirm', volume: 0.3, rate: 0.5 }] : [];
    case 'windup': return [{ sample: 'respawn', volume: 0.6, rate: 0.55, spatial: true }];
    case 'body-spawn': return [{ sample: 'respawn', volume: 0.12, rate: 1.6, spatial: true }];
    // Heist events
    case 'tiles-broken': {
      const hasSafe = event.was.includes(TILE.safe);
      const weight = Math.min(1, event.tiles.length / 4);
      if (event.cause === 'collapse') {
        return [{ sample: 'tileBreak', volume: 0.22 + weight * 0.18, rate: 0.68, gap: 0.07, spatial: true }];
      }
      return hasSafe
        ? [{ sample: 'safeBreak', volume: 0.62, rate: 1, spatial: true }]
        : [{ sample: 'tileBreak', volume: 0.35 + weight * 0.28, rate: 1.08 - weight * 0.2, gap: 0.04, spatial: true }];
    }
    case 'tnt-lit': return [{ sample: 'tntFuse', volume: 0.45, rate: 1, gap: 0.06, spatial: true }];
    case 'bounce': return [{ sample: 'bouncer', volume: 0.58, rate: 1 }];
    case 'hurt': {
      const rate = event.cause === 'collapse' ? 0.72 : event.cause === 'laser' ? 1.25 : 1;
      return [{ sample: 'hurt', volume: 0.85, rate }];
    }
    case 'heal': return [{ sample: 'heal', volume: 0.6, rate: 1 }];
    case 'pickup':
      if (event.kind === 'weapon') return [{ sample: 'pickup', volume: 0.65, rate: 1.05 }];
      if (event.kind === 'heart') return [{ sample: 'heal', volume: 0.55, rate: 1.05 }];
      return [{ sample: 'loot', volume: 0.45, rate: 1.15, gap: 0.04 }];
    case 'loot': return [{ sample: 'loot', volume: 0.32, rate: 0.95 + Math.min(0.45, event.amount / 200), gap: 0.05 }];
    case 'core-grabbed': return [{ sample: 'coreGrab', volume: 0.9, rate: 1 }];
    case 'alarm': return [{ sample: 'alarm', volume: 0.65, rate: 1 }];
    case 'exit-open': return [{ sample: 'exitOpen', volume: 0.72, rate: 1 }];
    case 'finished': return [];
    case 'aim-lock': return [{ sample: 'aimLock', volume: 0.42, rate: 1, gap: 0.08, spatial: true }];
    case 'popper-armed': return [{ sample: 'popperArm', volume: 0.5, rate: 1, gap: 0.06, spatial: true }];
    case 'bolt-fired': return [{ sample: 'boltFire', volume: 0.42, rate: 1, gap: 0.04, spatial: true }];
    case 'bolt-hit': return [{ sample: 'boltHit', volume: 0.35, rate: 1, gap: 0.04, spatial: true }];
    case 'boss-phase': return [{ sample: 'bossPhase', volume: 0.85, rate: 0.95 + event.phase * 0.08 }];
    case 'blink': return [{ sample: 'blink', volume: 0.55, rate: 1 }];
    case 'time-bonus': return [{ sample: 'timeBonus', volume: 0.42, rate: 1, gap: 0.08 }];
    case 'relic': {
      const rate = event.effect === 'second-wind' ? 0.75 : event.effect === 'lightning' ? 1.35 : 1;
      return [{ sample: 'relicProc', volume: 0.48, rate, gap: 0.06, spatial: event.effect !== 'second-wind' && event.effect !== 'leech' }];
    }
  }
}

const UI_CUES: Readonly<Record<UiSound, Cue>> = {
  hover: { sample: 'menuHover', volume: 0.16, rate: 1, gap: 0.03 },
  click: { sample: 'menuClick', volume: 0.35, rate: 1 },
  buy: { sample: 'menuBuy', volume: 0.5, rate: 1 },
  reroll: { sample: 'menuReroll', volume: 0.42, rate: 1 },
  back: { sample: 'menuBack', volume: 0.28, rate: 1 },
  grade: { sample: 'gradeStamp', volume: 0.65, rate: 1 },
  tick: { sample: 'countTick', volume: 0.18, rate: 1, gap: 0.04 },
};

const MAX_VOICES = 24;

export interface Voice {
  volume: number;
  /** Kill sounds are never cut short or skipped. */
  kill: boolean;
}

/** The quietest voice that isn't a kill, and the oldest of equals. Undefined if there is none. */
export function voiceToDrop<T extends Voice>(voices: readonly T[]): T | undefined {
  let quietest: T | undefined;
  for (const voice of voices) if (!voice.kill && (!quietest || voice.volume < quietest.volume)) quietest = voice;
  return quietest;
}

const RATE_VARIANCE = 0.05;
const VOLUME_VARIANCE = 0.12;

interface AmbienceLoops {
  collapseGain: GainNode;
  collapseFilter: BiquadFilterNode;
  windGain: GainNode;
  windFilter: BiquadFilterNode;
  laserGain: GainNode;
  coreGain: GainNode;
}

/** Distance from point p to segment ab. */
function segmentDistance(p: Readonly<Vec2>, a: Readonly<Vec2>, b: Readonly<Vec2>): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/** Missing files, blocked audio or no Web Audio at all just mean silence. */
export class RoomAudio {
  private context?: AudioContext;
  private masterGain?: GainNode;
  private sfxGain?: GainNode;
  private musicGain?: GainNode;
  private music?: MusicPlayer;
  private ambience?: AmbienceLoops;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly lastPlayed = new Map<string, number>();
  private readonly voices: (Voice & { source: AudioBufferSourceNode })[] = [];
  private volumes = { master: 0.8, effects: 0.9, music: 0.7 };
  private pendingSong?: { song: Song; after: number };
  private pendingMood: Mood = { ...CALM };

  /** Call from an input event: browsers only allow sound after one. */
  unlock(): void {
    try {
      this.context ??= this.create();
      if (this.context?.state === 'suspended') void this.context.resume().catch(() => {});
      if (this.music && this.pendingSong) {
        this.music.play(this.pendingSong.song, this.pendingSong.after);
        this.pendingSong = undefined;
      }
      this.music?.setMood(this.pendingMood);
    } catch {
      // No audio device or no permission: stay silent and try again next time.
    }
  }

  setVolumes(master: number, effects: number, music: number): void {
    this.volumes = { master, effects, music };
    if (!this.context) return;
    const now = this.context.currentTime;
    this.masterGain?.gain.setTargetAtTime(master, now, 0.03);
    this.sfxGain?.gain.setTargetAtTime(effects * 0.85, now, 0.03);
    this.musicGain?.gain.setTargetAtTime(music * 0.62, now, 0.03);
  }

  playMusic(song: Song, after = 0.06): void {
    if (this.music) {
      this.music.play(song, after);
      this.pendingSong = undefined;
    } else {
      this.pendingSong = { song, after };
    }
  }

  stopMusic(seconds = 0.35): void {
    this.pendingSong = undefined;
    this.music?.stop(seconds);
  }

  setMood(mood: Mood): void {
    this.pendingMood = { ...mood };
    this.music?.setMood(mood);
  }

  musicImpact(seconds: number): void {
    if (this.context?.state === 'running') this.music?.impact(seconds);
  }

  musicSting(kind: 'clear' | 'win' | 'lose' | 'unlock'): void {
    if (this.context?.state === 'running') this.music?.sting(kind);
  }

  playUi(kind: UiSound): void {
    const cue = UI_CUES[kind];
    if (cue.gap !== undefined) {
      const now = performance.now() / 1000;
      const key = `ui:${kind}`;
      if (now - (this.lastPlayed.get(key) ?? -Infinity) < cue.gap) return;
      this.lastPlayed.set(key, now);
    }
    this.playCue(cue, 0, 1, false);
  }

  play(event: HeistEvent, context: CueContext, listener: Readonly<Vec2>): void {
    for (const cue of cuesFor(event, context)) {
      if (cue.gap !== undefined) {
        const now = performance.now() / 1000;
        if (now - (this.lastPlayed.get(event.type) ?? -Infinity) < cue.gap) continue;
        this.lastPlayed.set(event.type, now);
      }
      const mix = cue.spatial ? calculateSpatialMix(event.position, listener) : { pan: 0, gain: 1 };
      this.playCue(cue, mix.pan, mix.gain, event.type === 'kill' || event.type === 'core-grabbed');
    }
  }

  /** Updates music scheduler and ambience loops from the current world state. Call every frame. */
  update(world?: HeistWorld, paused = false): void {
    const { context } = this;
    if (!context || context.state !== 'running') return;
    this.music?.update();
    this.updateAmbience(world, paused);
  }

  private updateAmbience(world: HeistWorld | undefined, paused: boolean): void {
    const amb = this.ambience;
    const ctx = this.context;
    if (!amb || !ctx) return;
    const now = ctx.currentTime;
    if (!world || paused || world.state.phase === 'finished') {
      amb.collapseGain.gain.setTargetAtTime(0, now, 0.12);
      amb.windGain.gain.setTargetAtTime(0, now, 0.12);
      amb.laserGain.gain.setTargetAtTime(0, now, 0.1);
      amb.coreGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }

    // 1. Collapse rumble
    const collapse = world.state.collapse;
    if (collapse) {
      const proximity = Math.max(0, Math.min(1, 1 - collapse.gap / 700));
      amb.collapseGain.gain.setTargetAtTime(0.08 + proximity * 0.24, now, 0.1);
      amb.collapseFilter.frequency.setTargetAtTime(90 + proximity * 240, now, 0.1);
    } else {
      amb.collapseGain.gain.setTargetAtTime(0, now, 0.15);
    }

    // 2. Speed wind
    const speed = Math.hypot(world.player.velocity.x, world.player.velocity.y);
    const wind = strength(speed, 650, 1900);
    amb.windGain.gain.setTargetAtTime(wind * 0.18, now, 0.08);
    amb.windFilter.frequency.setTargetAtTime(350 + wind * 1400, now, 0.08);

    // 3. Laser hum (closest active/warning laser)
    let laserLevel = 0;
    for (const laser of world.lasers) {
      if (laser.phase === 'off') continue;
      const dist = segmentDistance(world.player.position, laser.from, laser.to);
      const near = Math.max(0, 1 - dist / 460);
      const scale = laser.phase === 'on' ? 1 : 0.35;
      laserLevel = Math.max(laserLevel, near * scale);
    }
    amb.laserGain.gain.setTargetAtTime(laserLevel * 0.12, now, 0.06);

    // 4. Core hum (when core is still ungrabbed)
    if (world.level.core && !world.state.hasCore) {
      const dist = Math.hypot(world.player.position.x - world.level.core.x, world.player.position.y - world.level.core.y);
      const near = Math.max(0, 1 - dist / 520);
      amb.coreGain.gain.setTargetAtTime(near * near * 0.16, now, 0.1);
    } else {
      amb.coreGain.gain.setTargetAtTime(0, now, 0.12);
    }
  }

  private playCue(cue: Cue, pan: number, gain: number, kill: boolean): void {
    const { context, sfxGain } = this;
    if (!context || !sfxGain || context.state !== 'running' || gain <= 0.01) return;
    const buffer = this.resolveBuffer(cue.sample);
    if (!buffer) return;
    if (this.voices.length >= MAX_VOICES) {
      const dropped = voiceToDrop(this.voices);
      if (dropped) {
        this.voices.splice(this.voices.indexOf(dropped), 1);
        dropped.source.stop();
      } else if (!kill) {
        return;
      }
    }
    const source = context.createBufferSource();
    const volume = context.createGain();
    const panner = context.createStereoPanner();
    source.buffer = buffer;
    source.playbackRate.value = cue.rate * (1 + (Math.random() * 2 - 1) * RATE_VARIANCE);
    volume.gain.value = cue.volume * gain * (1 - Math.random() * VOLUME_VARIANCE);
    panner.pan.value = Math.max(-1, Math.min(1, pan * 0.7));
    source.connect(volume).connect(panner).connect(sfxGain);
    const voice = { source, volume: volume.gain.value, kill };
    this.voices.push(voice);
    source.onended = () => {
      const index = this.voices.indexOf(voice);
      if (index >= 0) this.voices.splice(index, 1);
      panner.disconnect();
    };
    const start = context.currentTime + (cue.delay ?? 0);
    source.start(start);
    if (cue.length !== undefined) {
      volume.gain.setTargetAtTime(0, start + cue.length * 0.6, cue.length * 0.15);
      source.stop(start + cue.length * 1.4);
    }
  }

  private resolveBuffer(sample: SampleName): AudioBuffer | undefined {
    if (sample in RECORDINGS) {
      const [name, count] = RECORDINGS[sample as RecordingName];
      const pick = this.buffers.get(`${name}-${1 + Math.floor(Math.random() * count)}`);
      if (pick) return pick;
      return this.buffers.get(`${name}-1`);
    }
    return this.buffers.get(`synth:${sample}`);
  }

  private create(): AudioContext | undefined {
    if (typeof AudioContext === 'undefined') return undefined;
    const context = new AudioContext({ latencyHint: 'interactive' });
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;

    this.masterGain = context.createGain();
    this.masterGain.gain.value = this.volumes.master;
    this.masterGain.connect(limiter).connect(context.destination);

    this.sfxGain = context.createGain();
    this.sfxGain.gain.value = this.volumes.effects * 0.85;
    this.sfxGain.connect(this.masterGain);

    this.musicGain = context.createGain();
    this.musicGain.gain.value = this.volumes.music * 0.62;
    this.musicGain.connect(this.masterGain);

    this.music = new MusicPlayer(context, this.musicGain);
    this.ambience = this.createAmbience(context, this.sfxGain);

    // Pre-render all procedural SFX once.
    for (const name of SYNTH_SOUNDS) {
      const data = renderSound(name, context.sampleRate);
      const buffer = context.createBuffer(1, data.length, context.sampleRate);
      buffer.copyToChannel(data, 0);
      this.buffers.set(`synth:${name}`, buffer);
    }

    // Load recorded OGG takes asynchronously.
    for (const [name, count] of Object.values(RECORDINGS)) {
      for (let index = 1; index <= count; index += 1) void this.load(context, `${name}-${index}`);
    }
    return context;
  }

  private createAmbience(context: AudioContext, destination: AudioNode): AmbienceLoops {
    const noiseBuffer = createNoiseLoop(context, 2.0);

    // Collapse rumble: low-passed looping noise
    const collapseSrc = context.createBufferSource();
    collapseSrc.buffer = noiseBuffer;
    collapseSrc.loop = true;
    const collapseFilter = context.createBiquadFilter();
    collapseFilter.type = 'lowpass';
    collapseFilter.frequency.value = 110;
    collapseFilter.Q.value = 1.2;
    const collapseGain = context.createGain();
    collapseGain.gain.value = 0;
    collapseSrc.connect(collapseFilter).connect(collapseGain).connect(destination);
    collapseSrc.start();

    // Speed wind: band-passed looping noise
    const windSrc = context.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windFilter = context.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 600;
    windFilter.Q.value = 1.6;
    const windGain = context.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter).connect(windGain).connect(destination);
    windSrc.start();

    // Laser hum: buzzy sawtooth through narrow bandpass
    const laserOsc = context.createOscillator();
    laserOsc.type = 'sawtooth';
    laserOsc.frequency.value = 120;
    const laserFilter = context.createBiquadFilter();
    laserFilter.type = 'bandpass';
    laserFilter.frequency.value = 360;
    laserFilter.Q.value = 3;
    const laserGain = context.createGain();
    laserGain.gain.value = 0;
    laserOsc.connect(laserFilter).connect(laserGain).connect(destination);
    laserOsc.start();

    // Core hum: warm detuned fifth oscillators
    const coreA = context.createOscillator();
    coreA.type = 'triangle';
    coreA.frequency.value = 110;
    const coreB = context.createOscillator();
    coreB.type = 'sine';
    coreB.frequency.value = 165.4;
    const coreGain = context.createGain();
    coreGain.gain.value = 0;
    coreA.connect(coreGain);
    coreB.connect(coreGain);
    coreGain.connect(destination);
    coreA.start();
    coreB.start();

    return { collapseGain, collapseFilter, windGain, windFilter, laserGain, coreGain };
  }

  private async load(context: AudioContext, name: string): Promise<void> {
    try {
      const response = await fetch(`/audio/${name}.ogg`);
      if (response.ok) this.buffers.set(name, await context.decodeAudioData(await response.arrayBuffer()));
    } catch {
      // The other takes of this sound still play.
    }
  }
}

function createNoiseLoop(context: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let seed = 0x1337beef;
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const white = seed / 0x80000000;
    last = (last + 0.08 * white) / 1.08;
    samples[i] = Math.max(-1, Math.min(1, last * 2.5));
  }
  return buffer;
}
