import { CALM, MusicPlayer, type Mood } from '../../../momentum/shell/music/player';
import type { Song } from '../../../momentum/shell/music/songs';
import type { Round } from '../../sim/types';
import type { Settings } from '../settings';
import { cuesFor, makeRoom, passing, TAKES, Whirrs, type Cue, type Listeners, type Playing } from './cues';
import { RATE, render, SOUNDS, type Sound } from './synth';

const MOST_VOICES = 22;
const MUSIC_LEVEL = 0.5;
const EFFECTS_LEVEL = 0.9;

/** All sound and music. No audio device or missing files just mean silence. */
export class PartyAudio {
  private context?: AudioContext;
  private broken = false;
  private master?: GainNode;
  private effects?: GainNode;
  private musicOut?: GainNode;
  private music?: MusicPlayer;
  private readonly rendered = new Map<Sound, Float32Array<ArrayBuffer>>();
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly lastPlayed = new Map<string, number>();
  private readonly playing: (Playing & { source: AudioBufferSourceNode })[] = [];
  private levels: Readonly<Settings>;
  private song?: Song;
  private mood: Mood = { ...CALM };
  private readonly whirrs = new Whirrs();

  constructor(settings: Readonly<Settings>) {
    this.levels = settings;
    // Rendered one at a time while the title waits, so the first click doesn't stutter.
    const queue = [...SOUNDS];
    const work = () => {
      const sound = queue.shift();
      if (!sound) return;
      this.rendered.set(sound, render(sound));
      setTimeout(work, 4);
    };
    setTimeout(work, 200);
  }

  /** Call from a key, click or button: browsers only allow sound after one. */
  unlock(): void {
    if (this.broken) return;
    try {
      this.context ??= this.create();
      if (this.context.state === 'suspended') void this.context.resume().catch(() => { /* Not a real gesture yet. */ });
    } catch {
      // No audio device. Trying again on every press would pile up contexts.
      this.broken = true;
    }
  }

  setLevels(settings: Readonly<Settings>): void {
    this.levels = settings;
    const { context } = this;
    if (!context) return;
    const { master, effects, music, muted } = settings;
    this.master!.gain.setTargetAtTime(muted ? 0 : master, context.currentTime, 0.03);
    this.effects!.gain.setTargetAtTime(effects * EFFECTS_LEVEL, context.currentTime, 0.03);
    this.musicOut!.gain.setTargetAtTime(music * MUSIC_LEVEL, context.currentTime, 0.03);
  }

  playSong(song: Song, after?: number): void {
    this.song = song;
    this.music?.play(song, after);
  }

  setMood(mood: Mood): void {
    this.mood = mood;
    this.music?.setMood(mood);
  }

  sting(kind: 'clear' | 'win' | 'lose'): void {
    if (this.context?.state === 'running') this.music?.sting(kind);
  }

  /** Call every frame. */
  update(): void {
    if (this.context?.state === 'running') this.music?.update();
  }

  /** Call once per simulation step. */
  hear(round: Round, listeners: Listeners): void {
    for (const event of round.events) for (const cue of cuesFor(event, round, listeners)) this.play(cue);
    for (const cue of passing(round, listeners)) this.play(cue);
    for (const cue of this.whirrs.listen(round, listeners)) this.play(cue);
  }

  ui(sound: Sound, volume = 0.3, rate = 1): void {
    this.play({ sound, volume, rate, pan: 0, priority: 5, delay: 0, gap: 0.03 });
  }

  private play({ sound, volume, rate, pan, priority, delay, gap }: Cue): void {
    const { context } = this;
    if (context?.state !== 'running') return;
    const now = context.currentTime;
    if (now - (this.lastPlayed.get(sound) ?? -Infinity) < gap) return;
    const buffer = this.bufferOf(sound);
    if (!buffer) return;
    if (this.playing.length >= MOST_VOICES) {
      const dropped = makeRoom(this.playing, priority);
      if (!dropped) return;
      this.playing.splice(this.playing.indexOf(dropped), 1);
      dropped.source.stop();
    }
    this.lastPlayed.set(sound, now);
    const source = context.createBufferSource();
    const gain = context.createGain();
    const panner = context.createStereoPanner();
    source.buffer = buffer;
    // Never quite the same twice.
    source.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    gain.gain.value = volume * (0.9 + Math.random() * 0.1);
    panner.pan.value = pan;
    source.connect(gain).connect(panner).connect(this.effects!);
    const entry = { source, priority, volume };
    this.playing.push(entry);
    source.onended = () => {
      const index = this.playing.indexOf(entry);
      if (index >= 0) this.playing.splice(index, 1);
      panner.disconnect();
    };
    source.start(now + delay);
  }

  private bufferOf(sound: Cue['sound']): AudioBuffer | undefined {
    if (sound in TAKES) return this.buffers.get(`${sound}-${1 + Math.floor(Math.random() * TAKES[sound as keyof typeof TAKES])}`);
    const ready = this.buffers.get(sound);
    if (ready) return ready;
    const samples = this.rendered.get(sound as Sound) ?? render(sound as Sound);
    const buffer = this.context!.createBuffer(1, samples.length, RATE);
    buffer.copyToChannel(samples, 0);
    this.buffers.set(sound, buffer);
    return buffer;
  }

  private create(): AudioContext {
    const context = new AudioContext({ latencyHint: 'interactive' });
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.14;
    this.master = context.createGain();
    this.effects = context.createGain();
    this.musicOut = context.createGain();
    this.master.connect(limiter).connect(context.destination);
    this.effects.connect(this.master);
    this.musicOut.connect(this.master);
    this.music = new MusicPlayer(context, this.musicOut);
    this.context = context;
    this.setLevels(this.levels);
    if (this.song) this.music.play(this.song);
    this.music.setMood(this.mood);
    for (const [name, count] of Object.entries(TAKES)) {
      for (let take = 1; take <= count; take += 1) void this.load(context, `${name}-${take}`);
    }
    return context;
  }

  private async load(context: AudioContext, name: string): Promise<void> {
    try {
      const response = await fetch(`/audio/${name}.ogg`);
      if (response.ok) this.buffers.set(name, await context.decodeAudioData(await response.arrayBuffer()));
    } catch { /* The synth layer still plays. */ }
  }
}
