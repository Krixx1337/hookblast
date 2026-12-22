import { RELOAD_TICKS } from './motion';
import type { Round } from './types';

export function effects() {
  const clips = new Map<string, HTMLAudioElement>();
  let muted = false;

  function play(name: string, volume = 0.24) {
    if (muted) return;
    let clip = clips.get(name);
    if (!clip) {
      clip = new Audio('/audio/' + name + '-1.ogg');
      clips.set(name, clip);
    }
    clip.volume = volume;
    clip.currentTime = 0;
    void clip.play().catch(() => { /* The browser may require a gesture first. */ });
  }

  return {
    mute() {
      muted = !muted;
      if (muted) clips.forEach(clip => clip.pause());
      else play('confirm');
      return muted;
    },
    update(round: Round, oldHook: string, oldScore: number) {
      const player = round.players[0];
      if (player.cooldown === RELOAD_TICKS) play('launcher-fire');
      if (player.hook.phase === 'attached' && oldHook !== 'attached') play('hook-attach');
      if (round.blasts.some(b => b.age === 0)) play('explosion', 0.14);
      if (player.score > oldScore || round.over) play('confirm');
    },
  };
}
