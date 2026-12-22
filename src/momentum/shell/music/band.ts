import type { Note } from './compose';
import { DRUMS, renderDrum, type Drum } from './drums';
import type { Song } from './songs';
import { frequency } from './theory';

/** Balance between the drums, before the layer volumes. */
const DRUM_LEVELS: Readonly<Record<Drum, number>> = {
  kick: 0.52, snare: 0.44, clap: 0.34, hat: 0.2, openHat: 0.19, rim: 0.26, shaker: 0.17, tom: 0.42, clank: 0.2, crash: 0.26, ride: 0.16,
};
const DRUM_PAN: Readonly<Partial<Record<Drum, number>>> = { hat: 0.25, openHat: 0.3, shaker: -0.35, rim: -0.25, clank: 0.4, ride: -0.3 };

interface Envelope {
  attack: number;
  /** Time constant of the fall towards `sustain`. */
  decay: number;
  sustain: number;
  release: number;
}

/** Where a note goes: the dry layer, plus shares for the echo and the room. */
export interface Outputs {
  readonly dry: AudioNode;
  readonly echo: AudioNode;
  readonly room: AudioNode;
}

/** Plays single notes. Every note is a handful of nodes that free themselves when it ends. */
export class Band {
  private readonly drums = new Map<Drum, AudioBuffer>();
  private readonly vibrato: OscillatorNode;
  private readonly vibratoDepth: GainNode;

  constructor(private readonly context: BaseAudioContext) {
    for (const drum of DRUMS) {
      const samples = renderDrum(drum, context.sampleRate);
      const buffer = context.createBuffer(1, samples.length, context.sampleRate);
      buffer.copyToChannel(samples, 0);
      this.drums.set(drum, buffer);
    }
    this.vibrato = context.createOscillator();
    this.vibrato.frequency.value = 5.4;
    this.vibratoDepth = context.createGain();
    this.vibratoDepth.gain.value = 9;
    this.vibrato.connect(this.vibratoDepth);
    this.vibrato.start();
  }

  play(note: Note, song: Song, leadSound: Song['leads'][number], time: number, stepSeconds: number, outputs: Outputs): void {
    if ('drum' in note) {
      this.drum(note.drum, note.loudness, time, outputs);
      return;
    }
    const seconds = note.steps * stepSeconds;
    if ('pitches' in note) this.chord(song.chords, note.pitches, note.loudness, time, seconds, outputs);
    else if (note.layer === 'bass') this.bass(song.bass, note.pitch, note.loudness, time, seconds, outputs);
    else if (note.layer === 'arp') this.arp(song.arp, note.pitch, note.loudness, time, outputs);
    else this.lead(leadSound, note.pitch, note.loudness, time, seconds, outputs);
  }

  drum(drum: Drum, loudness: number, time: number, { dry, room }: Outputs, rate = 1): void {
    const source = this.context.createBufferSource();
    source.buffer = this.drums.get(drum)!;
    source.playbackRate.value = rate;
    const gain = this.context.createGain();
    gain.gain.value = loudness * DRUM_LEVELS[drum];
    source.connect(gain);
    const pan = DRUM_PAN[drum];
    if (pan === undefined) {
      gain.connect(dry);
      if (drum !== 'kick') this.send(gain, room, 0.12);
    } else {
      const panner = this.context.createStereoPanner();
      panner.pan.value = pan;
      gain.connect(panner).connect(dry);
    }
    source.start(time);
  }

  private bass(sound: Song['bass'], pitch: number, loudness: number, time: number, seconds: number, { dry }: Outputs): void {
    const { context } = this;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    const hold = Math.max(0.09, seconds * 0.92);
    if (sound === 'round') {
      const amp = this.envelope(time, hold, 0.34 * loudness, { attack: 0.004, decay: 0.22, sustain: 0.55, release: 0.05 });
      filter.frequency.setValueAtTime(1100, time);
      filter.frequency.setTargetAtTime(380, time, 0.07);
      filter.Q.value = 2;
      this.osc('triangle', pitch, time, amp.end, 1).connect(filter);
      this.osc('sawtooth', pitch, time, amp.end, 0.42).connect(filter);
      filter.connect(amp.node).connect(dry);
    } else if (sound === 'acid') {
      const amp = this.envelope(time, hold, 0.25 * loudness, { attack: 0.003, decay: 0.16, sustain: 0.5, release: 0.04 });
      filter.Q.value = 9;
      filter.frequency.setValueAtTime(400 + 1700 * loudness, time);
      filter.frequency.setTargetAtTime(260, time, 0.06);
      this.osc('sawtooth', pitch, time, amp.end, 0.8).connect(filter);
      filter.connect(amp.node).connect(dry);
      this.osc('sine', pitch, time, amp.end, 0.9).connect(amp.node);
    } else {
      const amp = this.envelope(time, hold, 0.26 * loudness, { attack: 0.006, decay: 0.3, sustain: 0.8, release: 0.05 });
      filter.Q.value = 3;
      filter.frequency.setValueAtTime(520, time);
      filter.frequency.linearRampToValueAtTime(900, time + hold);
      this.osc('sawtooth', pitch, time, amp.end, 0.42, -13).connect(filter);
      this.osc('sawtooth', pitch, time, amp.end, 0.42, 13).connect(filter);
      filter.connect(amp.node).connect(dry);
      this.osc('sine', pitch, time, amp.end, 0.8).connect(amp.node);
    }
  }

  private chord(sound: Song['chords'], pitches: readonly number[], loudness: number, time: number, seconds: number, { dry, echo, room }: Outputs): void {
    const { context } = this;
    const each = loudness / Math.sqrt(pitches.length);
    if (sound === 'keys') {
      // An electric piano: a sine bent by another sine that dies away quickly.
      const amp = this.envelope(time, Math.max(0.16, seconds), 0.42 * each, { attack: 0.004, decay: 0.5, sustain: 0.25, release: 0.16 });
      for (const pitch of pitches) this.fm(pitch, 1, 1.5 * loudness, 0.18, time, amp.end).connect(amp.node);
      amp.node.connect(dry);
      this.send(amp.node, room, 0.3);
      return;
    }
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    if (sound === 'stab') {
      const amp = this.envelope(time, Math.max(0.12, seconds * 0.9), 0.38 * each, { attack: 0.003, decay: 0.16, sustain: 0.45, release: 0.09 });
      filter.Q.value = 2;
      filter.frequency.setValueAtTime(5600, time);
      filter.frequency.setTargetAtTime(1500, time, 0.1);
      for (const pitch of pitches) {
        this.osc('sawtooth', pitch, time, amp.end, 0.7, -8).connect(filter);
        this.osc('sawtooth', pitch, time, amp.end, 0.7, 8).connect(filter);
      }
      filter.connect(amp.node).connect(dry);
      this.send(amp.node, echo, 0.14);
      this.send(amp.node, room, 0.2);
      return;
    }
    const amp = this.envelope(time, seconds, 0.25 * each, { attack: 0.18, decay: 1.5, sustain: 0.8, release: 0.5 });
    filter.frequency.setValueAtTime(700, time);
    filter.frequency.linearRampToValueAtTime(1500, time + seconds);
    for (const pitch of pitches) {
      this.osc('sawtooth', pitch, time, amp.end, 0.6, -10).connect(filter);
      this.osc('triangle', pitch, time, amp.end, 0.9, 7).connect(filter);
    }
    filter.connect(amp.node).connect(dry);
    this.send(amp.node, room, 0.45);
  }

  private arp(sound: Song['arp'], pitch: number, loudness: number, time: number, { dry, echo, room }: Outputs): void {
    if (sound === 'glass') {
      const amp = this.envelope(time, 0.05, 0.15 * loudness, { attack: 0.002, decay: 0.16, sustain: 0.3, release: 0.35 });
      this.fm(pitch, 3.5, 1.1, 0.06, time, amp.end).connect(amp.node);
      amp.node.connect(dry);
      this.send(amp.node, echo, 0.4);
      this.send(amp.node, room, 0.5);
      return;
    }
    const amp = this.envelope(time, 0.05, 0.17 * loudness, { attack: 0.002, decay: 0.05, sustain: 0.2, release: 0.08 });
    this.osc('square', pitch, time, amp.end, 0.5).connect(amp.node);
    this.osc('triangle', pitch, time, amp.end, 0.8).connect(amp.node);
    amp.node.connect(dry);
    this.send(amp.node, echo, 0.35);
  }

  private lead(sound: Song['leads'][number], pitch: number, loudness: number, time: number, seconds: number, { dry, echo, room }: Outputs): void {
    const { context } = this;
    const hold = Math.max(0.08, seconds * 0.94);
    if (sound === 'vibes') {
      const amp = this.envelope(time, Math.max(0.3, hold), 0.24 * loudness, { attack: 0.003, decay: 0.55, sustain: 0.1, release: 0.3 });
      this.fm(pitch, 4, 0.7, 0.05, time, amp.end).connect(amp.node);
      amp.node.connect(dry);
      this.send(amp.node, echo, 0.22);
      this.send(amp.node, room, 0.4);
      return;
    }
    if (sound === 'whistle') {
      const amp = this.envelope(time, hold, 0.18 * loudness, { attack: 0.03, decay: 0.4, sustain: 0.8, release: 0.07 });
      const voice = this.osc('sine', pitch, time, amp.end, 1, 0, true);
      // Whistlers slide into their notes.
      voice.source.detune.setValueAtTime(-90, time);
      voice.source.detune.linearRampToValueAtTime(0, time + 0.05);
      voice.connect(amp.node);
      this.osc('triangle', pitch + 12, time, amp.end, 0.12).connect(amp.node);
      amp.node.connect(dry);
      this.send(amp.node, echo, 0.2);
      this.send(amp.node, room, 0.4);
      return;
    }
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    const brass = sound === 'brass';
    const amp = this.envelope(time, hold, (brass ? 0.22 : 0.23) * loudness,
      brass ? { attack: 0.018, decay: 0.3, sustain: 0.75, release: 0.07 } : { attack: 0.004, decay: 0.2, sustain: 0.6, release: 0.06 });
    filter.Q.value = brass ? 1.5 : 1;
    filter.frequency.setValueAtTime(brass ? 700 : 4200, time);
    if (brass) filter.frequency.linearRampToValueAtTime(3000, time + 0.05);
    filter.frequency.setTargetAtTime(brass ? 1500 : 2200, time + 0.05, 0.12);
    this.osc(brass ? 'sawtooth' : 'square', pitch, time, amp.end, 0.7, -5, true).connect(filter);
    this.osc('sawtooth', pitch, time, amp.end, brass ? 0.7 : 0.35, 6, true).connect(filter);
    if (brass) this.osc('sawtooth', pitch - 12, time, amp.end, 0.35).connect(filter);
    filter.connect(amp.node).connect(dry);
    this.send(amp.node, echo, 0.24);
    this.send(amp.node, room, 0.18);
  }

  private osc(type: OscillatorType, pitch: number, start: number, end: number, level: number, detune = 0, vibrato = false) {
    const source = this.context.createOscillator();
    source.type = type;
    source.frequency.value = frequency(pitch);
    source.detune.value = detune;
    const gain = this.context.createGain();
    gain.gain.value = level;
    source.connect(gain);
    if (vibrato) this.vibratoDepth.connect(source.detune);
    source.onended = () => {
      if (vibrato) this.vibratoDepth.disconnect(source.detune);
    };
    source.start(start);
    source.stop(end);
    return { source, connect: (to: AudioNode) => gain.connect(to) };
  }

  /** A sine whose pitch is shaken by another at `ratio` times its own; `index` is how brightly. */
  private fm(pitch: number, ratio: number, index: number, decay: number, start: number, end: number): GainNode {
    const { context } = this;
    const base = frequency(pitch);
    const carrier = context.createOscillator();
    carrier.frequency.value = base;
    const modulator = context.createOscillator();
    modulator.frequency.value = base * ratio;
    const depth = context.createGain();
    depth.gain.setValueAtTime(base * ratio * index, start);
    depth.gain.setTargetAtTime(base * ratio * index * 0.12, start, decay);
    modulator.connect(depth).connect(carrier.frequency);
    const out = context.createGain();
    carrier.connect(out);
    for (const source of [carrier, modulator]) {
      source.start(start);
      source.stop(end);
    }
    return out;
  }

  private envelope(time: number, seconds: number, peak: number, { attack, decay, sustain, release }: Envelope): { node: GainNode; end: number } {
    const node = this.context.createGain();
    const { gain } = node;
    gain.setValueAtTime(0, time);
    gain.linearRampToValueAtTime(peak, time + attack);
    gain.setTargetAtTime(peak * sustain, time + attack, decay);
    const off = time + Math.max(attack, seconds);
    gain.setTargetAtTime(0, off, release / 3);
    return { node, end: off + release * 2 };
  }

  private send(from: AudioNode, to: AudioNode, amount: number): void {
    const gain = this.context.createGain();
    gain.gain.value = amount;
    from.connect(gain).connect(to);
  }
}
