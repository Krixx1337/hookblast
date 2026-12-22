/** Dev only: open /party-gallery.html#scene. `gallery.jump(ticks)` runs ahead and freezes there. */
import { ARENAS, createRound, step } from '../sim';
import type { BotId } from '../sim/types';
import { createPartyRenderer, SEAT_LOOKS } from './index';
import { scenes, type Scene } from './gallery-scenes';

const bots: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
let seed = 1;
for (const { id, event } of ARENAS) {
  scenes['real:' + id] = () => {
    const round = createRound({ event, arena: id, seed: seed++, difficulty: 'normal', drivers: bots.map(bot => ({ kind: 'bot', bot })) });
    const looks = SEAT_LOOKS.map((look, i) => i ? look : { ...look, tag: 'YOU' });
    return { round, looks, tick: () => { step(round, []); return round.events; } };
  };
}

const renderer = await createPartyRenderer(document.querySelector('canvas')!);
const picker = document.querySelector<HTMLSelectElement>('#scene')!;
picker.append(...Object.keys(scenes).map(name => new Option(name)));
let scene: Scene;
let t = 0;
let paused = false;
const cost: number[] = [];

function load(name: string) {
  picker.value = name;
  scene = scenes[name]();
  t = 0;
  renderer.start(scene.round, scene.looks);
}

function advance() {
  const { round } = scene;
  const real = picker.value.startsWith('real');
  const events = scene.tick(t++);
  if (!real) {
    round.tick += 1;
    round.events = events;
  }
  renderer.observe(round);
}

function draw(alpha: number, dt: number) {
  const before = performance.now();
  renderer.draw(scene.round, alpha, dt);
  cost.push(performance.now() - before);
  if (cost.length > 300) cost.shift();
}

let last = performance.now();
let owed = 0;
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused) {
    owed += dt * 60 * renderer.timeScale();
    for (; owed >= 1; owed--) advance();
    draw(owed, dt);
  }
  requestAnimationFrame(frame);
}

const pause = () => { paused = !paused; };
document.querySelector('#pause')!.addEventListener('click', pause);
picker.addEventListener('change', () => { location.hash = picker.value; });
window.addEventListener('hashchange', () => load(decodeURIComponent(location.hash.slice(1)) || 'moods'));
load(decodeURIComponent(location.hash.slice(1)) || 'moods');
requestAnimationFrame(frame);

Object.assign(window, {
  gallery: {
    renderer,
    load(name: string, ticks = 0) { load(name); this.jump(ticks); },
    /** Runs whole simulated frames, so slow motion shows as it would in play. */
    jump(frames: number) {
      paused = true;
      for (let i = 0; i < frames; i++) {
        owed += renderer.timeScale();
        for (; owed >= 1; owed--) advance();
        draw(owed, 1 / 60);
      }
      return scene.round.tick;
    },
    cost() {
      const sorted = [...cost].sort((a, b) => a - b);
      return { mean: cost.reduce((a, b) => a + b, 0) / cost.length, p95: sorted[Math.floor(sorted.length * 0.95)], max: sorted.at(-1) };
    },
  },
});
