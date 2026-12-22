import type { RoomEvent, Vec2 } from '@hookblast/momentum';
import { calculateSpatialMix } from '../game/AudioSystem';

const SAMPLES = {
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

type SampleName = keyof typeof SAMPLES;

export interface Cue {
  sample: SampleName;
  volume: number;
  rate: number;
  /** Follows the event's position. Off for anything that is about the player. */
  spatial?: boolean;
}

export interface CueContext {
  /** Player speed just before the tick. */
  speed: number;
  /** Downward speed just before the tick. */
  fallSpeed: number;
  /** The kill counts for the chain. Breaking a crate doesn't. */
  chainKill: boolean;
}

/** 0..1, so louder and deeper cues follow how fast things were going. */
const strength = (speed: number, low: number, high: number): number => Math.max(0, Math.min(1, (speed - low) / (high - low)));

/** Each event's sounds. Every verb has its own pitch, as many share a recording. */
export function cuesFor(event: RoomEvent, context: CueContext): readonly Cue[] {
  switch (event.type) {
    case 'fire': return [{ sample: 'launcher', volume: 0.55, rate: 1 }];
    case 'dry-fire': return [{ sample: 'hook', volume: 0.22, rate: 2.1 }];
    case 'jump': return [{ sample: 'groundJump', volume: 0.4, rate: 1 }];
    case 'air-jump': return [{ sample: 'airJump', volume: 0.42, rate: 1.05 }];
    case 'land': {
      const force = strength(context.fallSpeed, 250, 1600);
      return force > 0 ? [{ sample: 'groundJump', volume: 0.12 + force * 0.45, rate: 0.8 - force * 0.25 }] : [];
    }
    case 'respawn': return [{ sample: 'respawn', volume: 0.5, rate: 1 }];
    case 'charge-gained': return [{ sample: 'confirm', volume: 0.16, rate: 1.7 }];
    case 'hook-launch': return [{ sample: 'launcher', volume: 0.14, rate: 2 }];
    case 'hook-miss': return [{ sample: 'hook', volume: 0.14, rate: 0.6 }];
    case 'hook-release': return [{ sample: 'airJump', volume: 0.1, rate: 1.7 }];
    case 'hook-attach': return [{ sample: 'hook', volume: 0.45 + strength(context.speed, 400, 2000) * 0.3, rate: event.bodyId === undefined ? 1 : 1.25 }];
    case 'catch': return [{ sample: 'hook', volume: 0.55, rate: 0.75 }, { sample: 'confirm', volume: 0.2, rate: 1.2 }];
    case 'throw': return [{ sample: 'launcher', volume: 0.5, rate: 1.45 }, { sample: 'airJump', volume: 0.4, rate: 0.7 }];
    case 'explosion': return [{ sample: 'explosion', volume: 0.65, rate: 1, spatial: true }];
    case 'impact': {
      const force = strength(event.speed, 300, 2200);
      return [{ sample: 'hit', volume: 0.15 + force * 0.6, rate: 1.25 - force * 0.45, spatial: true }];
    }
    case 'kill': {
      const force = strength(event.speed, 700, 2400);
      const crunch: Cue = { sample: 'death', volume: 0.35 + force * 0.45, rate: 1.3 - force * 0.35, spatial: true };
      // Each kill in a chain rings one step higher, up to an octave and a bit.
      return context.chainKill
        ? [crunch, { sample: 'confirm', volume: 0.42, rate: 0.8 * 2 ** (Math.min(event.chain, 14) / 12) }]
        : [{ ...crunch, volume: crunch.volume * 0.5 }];
    }
    case 'player-hit': return [{ sample: 'hit', volume: 0.85, rate: 0.7 }];
    case 'fell': return [{ sample: 'death', volume: 0.6, rate: 0.75 }];
    // Losing one kill isn't news.
    case 'chain-lost': return event.chain >= 2 ? [{ sample: 'confirm', volume: 0.3, rate: 0.5 }] : [];
    case 'windup': return [{ sample: 'respawn', volume: 0.6, rate: 0.55, spatial: true }];
    case 'body-spawn': return [{ sample: 'respawn', volume: 0.12, rate: 1.6, spatial: true }];
  }
}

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

/** Missing files, blocked audio or no Web Audio at all just mean silence. */
export class RoomAudio {
  private context?: AudioContext;
  private output?: GainNode;
  private readonly buffers = new Map<string, AudioBuffer>();
  /** Oldest first. */
  private readonly voices: (Voice & { source: AudioBufferSourceNode })[] = [];

  /** Call from an input event: browsers only allow sound after one. */
  unlock(): void {
    try {
      this.context ??= this.create();
      if (this.context?.state === 'suspended') void this.context.resume().catch(() => {});
    } catch {
      // No audio device or no permission: stay silent and try again next time.
    }
  }

  play(event: RoomEvent, context: CueContext, listener: Readonly<Vec2>): void {
    for (const cue of cuesFor(event, context)) {
      const mix = cue.spatial ? calculateSpatialMix(event.position, listener) : { pan: 0, gain: 1 };
      this.playCue(cue, mix.pan, mix.gain, event.type === 'kill');
    }
  }

  private playCue(cue: Cue, pan: number, gain: number, kill: boolean): void {
    const { context, output } = this;
    if (!context || !output || context.state !== 'running' || gain <= 0.01) return;
    const [name, count] = SAMPLES[cue.sample];
    const buffer = this.buffers.get(`${name}-${1 + Math.floor(Math.random() * count)}`);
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
    panner.pan.value = pan * 0.7;
    source.connect(volume).connect(panner).connect(output);
    const voice = { source, volume: volume.gain.value, kill };
    this.voices.push(voice);
    source.onended = () => {
      const index = this.voices.indexOf(voice);
      if (index >= 0) this.voices.splice(index, 1);
      panner.disconnect();
    };
    source.start();
  }

  private create(): AudioContext | undefined {
    if (typeof AudioContext === 'undefined') return undefined;
    const context = new AudioContext({ latencyHint: 'interactive' });
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    this.output = context.createGain();
    this.output.gain.value = 0.8;
    this.output.connect(limiter).connect(context.destination);
    for (const [name, count] of Object.values(SAMPLES)) {
      for (let index = 1; index <= count; index += 1) void this.load(context, `${name}-${index}`);
    }
    return context;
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
