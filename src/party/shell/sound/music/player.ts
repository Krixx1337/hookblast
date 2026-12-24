import { Band, type Outputs } from './band';
import { LAYERS, Score, type Layer } from './compose';
import type { Song } from './types';

/** How the game feels right now, 0..1 each. Safe to change every frame. */
export interface Mood {
  /** How much is happening in the round. Brings in layers. */
  heat: number;
  /** How tense the round is. Speeds up the music. */
  tension: number;
  /** A menu is open over the game. */
  muffled: boolean;
}

export const CALM: Readonly<Mood> = { heat: 0, tension: 0, muffled: false };

const LAYER_LEVELS: Readonly<Record<Layer, number>> = { drums: 0.85, perc: 0.9, bass: 0.95, chords: 0.95, arp: 0.95, lead: 1 };
/** Heat where each layer starts to come in, and where it is all there. Nothing drops below `floor`. */
const ENTRANCES: Readonly<Record<Layer, readonly [from: number, to: number, floor: number]>> = {
  drums: [0, 0.3, 0.7], bass: [0, 0.2, 0.85], chords: [0, 0.2, 0.8], perc: [0.08, 0.45, 0.25], arp: [0.2, 0.6, 0.12], lead: [0.1, 0.5, 0.62],
};

export function layerLevel(layer: Layer, heat: number): number {
  const [from, to, floor] = ENTRANCES[layer];
  const share = Math.max(0, Math.min(1, (heat - from) / (to - from)));
  return LAYER_LEVELS[layer] * (floor + (1 - floor) * share);
}

/** Tension speeds the music up by this much at most. */
const RUSHED = 0.05;

/** The song's tempo at the current tension, as seconds per step. */
export const stepSeconds = (song: Song, tension: number): number => 60 / (song.bpm * (1 + RUSHED * tension)) / 4;

/** Notes are handed over this long before they sound, so a slow frame can't leave a hole. */
export const LOOKAHEAD = 0.25;
const FADE_OUT = 0.35;

/** One playing song with its own faders, so an old one can fade while the next starts. */
class Stage {
  readonly score: Score;
  readonly out: GainNode;
  private readonly layers: Record<Layer, GainNode>;
  readonly outputs: Record<Layer, Outputs>;
  step = 0;

  constructor(context: BaseAudioContext, readonly song: Song, public nextTime: number, buses: Buses) {
    this.score = new Score(song);
    this.out = context.createGain();
    this.out.connect(buses.direct);
    const pumped = context.createGain();
    pumped.connect(buses.pumped);
    const layers = {} as Record<Layer, GainNode>;
    const outputs = {} as Record<Layer, Outputs>;
    // Echo and room sit behind the stage's fader too, or a cut song would leave its tail ringing.
    const echo = context.createGain();
    echo.connect(buses.echo);
    const room = context.createGain();
    room.connect(buses.room);
    for (const layer of LAYERS) {
      const gain = context.createGain();
      gain.gain.value = layerLevel(layer, 0);
      gain.connect(layer === 'drums' || layer === 'perc' ? this.out : pumped);
      layers[layer] = gain;
      outputs[layer] = { dry: gain, echo, room };
    }
    this.layers = layers;
    this.outputs = outputs;
    this.faders = [this.out, pumped, echo, room];
  }

  private readonly faders: readonly GainNode[];

  setHeat(heat: number, now: number): void {
    for (const layer of LAYERS) {
      const { gain } = this.layers[layer];
      const target = layerLevel(layer, heat);
      // Layers arrive with the action and linger a little after it.
      gain.setTargetAtTime(target, now, target > gain.value ? 0.25 : 1.6);
    }
  }

  fade(now: number, seconds: number): void {
    for (const { gain } of this.faders) {
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(0, now, seconds / 4);
    }
  }

  disconnect(): void { for (const fader of this.faders) fader.disconnect(); }
}

interface Buses {
  readonly direct: AudioNode;
  /** Ducks under every kick drum. */
  readonly pumped: AudioNode;
  readonly echo: AudioNode;
  readonly room: AudioNode;
}

/** Works on any audio context, so whole songs can be rendered and measured offline. */
export class MusicPlayer {
  private readonly band: Band;
  private readonly buses: Buses & { pumped: GainNode };
  private readonly echoDelay: DelayNode;
  private readonly filter: BiquadFilterNode;
  private stage?: Stage;
  private mood: Mood = { ...CALM };
  private appliedHeat = -1;
  private readonly fading: { stage: Stage; until: number }[] = [];

  constructor(private readonly context: BaseAudioContext, destination: AudioNode) {
    this.band = new Band(context);
    this.filter = context.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 18000;
    const glue = context.createDynamicsCompressor();
    glue.threshold.value = -16;
    glue.ratio.value = 3;
    glue.attack.value = 0.012;
    glue.release.value = 0.18;
    const air = context.createBiquadFilter();
    air.type = 'highshelf';
    air.frequency.value = 4500;
    air.gain.value = 4;
    this.filter.connect(glue).connect(air).connect(destination);

    const pumped = context.createGain();
    pumped.connect(this.filter);
    this.echoDelay = context.createDelay(1.5);
    const feedback = context.createGain();
    feedback.gain.value = 0.36;
    const echoTone = context.createBiquadFilter();
    echoTone.type = 'bandpass';
    echoTone.frequency.value = 1500;
    echoTone.Q.value = 0.5;
    this.echoDelay.connect(echoTone).connect(feedback).connect(this.echoDelay);
    echoTone.connect(pumped);
    const room = context.createConvolver();
    room.buffer = roomImpulse(context);
    const roomLevel = context.createGain();
    roomLevel.gain.value = 0.5;
    room.connect(roomLevel).connect(this.filter);
    this.buses = { direct: this.filter, pumped, echo: this.echoDelay, room };
  }

  /** Switches songs. The same one just carries on. `after` seconds of near silence set up a big entrance. */
  play(song: Song, after = 0.06): void {
    if (this.stage?.song === song) return;
    this.stop(after < 0.1 ? FADE_OUT : 0.08);
    const start = this.context.currentTime + Math.max(0.05, after);
    this.stage = new Stage(this.context, song, start, this.buses);
    this.echoDelay.delayTime.setValueAtTime(stepSeconds(song, 0) * 3, this.context.currentTime);
    this.appliedHeat = -1;
  }

  private stop(seconds: number): void {
    if (!this.stage) return;
    const now = this.context.currentTime;
    this.stage.fade(now, seconds);
    this.fading.push({ stage: this.stage, until: now + seconds + 0.5 });
    this.stage = undefined;
  }

  setMood(mood: Mood): void {
    const now = this.context.currentTime;
    const changed = mood.muffled !== this.mood.muffled;
    this.mood = { ...mood };
    // Small steps are enough: writing automation every frame would only pile up events.
    if (Math.abs(mood.heat - this.appliedHeat) > 0.04) {
      this.appliedHeat = mood.heat;
      this.stage?.setHeat(mood.heat, now);
    }
    if (!changed) return;
    this.filter.frequency.setTargetAtTime(mood.muffled ? 420 : 18000, now, 0.12);
  }

  /** Schedules everything due in the next moments. Call often; gaps up to LOOKAHEAD don't matter. */
  update(until = this.context.currentTime + LOOKAHEAD): void {
    const now = this.context.currentTime;
    while (this.fading.length > 0 && this.fading[0].until < now) this.fading.shift()!.stage.disconnect();
    const { stage } = this;
    if (!stage) return;
    // After a long stall, pick up from now rather than playing the missed notes all at once.
    if (stage.nextTime < now - 0.05) stage.nextTime = now + 0.05;
    while (stage.nextTime < until) this.scheduleStep(stage);
  }

  /** A short phrase over whatever plays at the end of a round or match. */
  sting(kind: 'clear' | 'win' | 'lose'): void {
    const phrases = {
      clear: [[64, 0, 1], [67, 1, 1], [71, 2, 1], [76, 3, 4]],
      win: [[64, 0, 2], [67, 2, 1], [71, 3, 1], [76, 4, 2], [74, 6, 1], [76, 7, 1], [79, 8, 2], [83, 10, 8]],
      lose: [[64, 0, 2], [63, 2, 2], [62, 4, 2], [58, 6, 8]],
    } as const;
    const outputs = { dry: this.buses.direct, echo: this.buses.echo, room: this.buses.room };
    const start = this.context.currentTime + 0.02;
    const step = kind === 'lose' ? 0.13 : 0.085;
    for (const [pitch, at, steps] of phrases[kind]) {
      this.band.lead('brass', pitch, 1.15, start + at * step, steps * step, outputs);
    }
  }

  private scheduleStep(stage: Stage): void {
    const { heat, tension } = this.mood;
    const seconds = stepSeconds(stage.song, tension);
    const time = stage.nextTime + (stage.step % 2 === 1 ? stage.song.swing * seconds : 0);
    const lead = stage.song.leads[stage.score.leadIndex(stage.step)];
    for (const note of stage.score.at(stage.step, Math.max(heat, tension))) {
      this.band.play(note, stage.song, lead, time, seconds, stage.outputs[note.layer]);
      if (note.layer === 'drums' && note.drum === 'kick') this.pump(time, note.loudness);
    }
    stage.step += 1;
    stage.nextTime += seconds;
  }

  /** Everything but the drums makes way for the kick, then swells back. */
  private pump(time: number, loudness: number): void {
    const { gain } = this.buses.pumped;
    gain.setValueAtTime(1 - 0.5 * loudness, time);
    gain.setTargetAtTime(1, time + 0.03, 0.07);
  }
}

/** A small bright room: decaying noise, different in each ear. */
function roomImpulse(context: BaseAudioContext): AudioBuffer {
  const length = Math.floor(context.sampleRate * 1.1);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  let seed = 12345;
  for (let channel = 0; channel < 2; channel += 1) {
    const samples = buffer.getChannelData(channel);
    let smooth = 0;
    for (let index = 0; index < length; index += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      smooth += (seed / 0x80000000 - smooth) * 0.6;
      samples[index] = smooth * Math.exp((-5.5 * index) / length);
    }
  }
  return buffer;
}
