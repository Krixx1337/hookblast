import './style.css';
import { controls } from './controls';
import { effects } from './effects';
import { colors } from './gummies';
import { createRenderer } from './render';
import { createRound, names, step } from './round';
import type { Mode } from './types';

const goals = {
  playground: 'Fire at your feet to blast off. Hold hook to swing, release to fly.',
  ring: 'Blast rivals into the water. Recover with your hook!',
  volley: 'Land the ball on the right. First to 3 wins.',
  race: 'Pass all 3 gates in order, twice.',
};
const modes = Object.keys(goals) as Mode[];

const byId = (id: string) => document.getElementById(id)!;
const canvas = document.querySelector('canvas')!;
const buttons = document.querySelectorAll<HTMLButtonElement>('nav button');
const overlay = byId('overlay');
const action = byId('action');
const pauseButton = document.querySelector<HTMLButtonElement>('#pause')!;
const audio = effects();
const tickMs = 1000 / 60;

async function start() {
  await document.fonts.load('700 18px Fredoka');
  const draw = await createRenderer(canvas);
  let round = createRound('playground');
  let paused = false;
  let previous = performance.now();
  let elapsed = 0;
  let pad: boolean | undefined;
  const input = controls(canvas, () => setPaused(true), () => choose(round.mode),
    () => choose(modes[(modes.indexOf(round.mode) + 1) % modes.length]));

  function panel() {
    overlay.hidden = !paused && !round.over;
    pauseButton.disabled = round.over;
    pauseButton.title = paused ? 'Resume (Esc)' : 'Pause (Esc)';
    pauseButton.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
    byId('pause-icon').setAttribute('d', paused ? 'M7 5L18 12L7 19Z' : 'M8 5v14m8-14v14');
    if (overlay.hidden) return;
    overlay.querySelector('h2')!.textContent = round.over ? round.result : 'Paused';
    overlay.querySelector('p')!.textContent = goals[round.mode];
    action.textContent = round.over ? 'Play again' : 'Resume';
    action.hidden = false;
  }

  function setPaused(value: boolean) {
    if (round.over) return;
    paused = value;
    input.clear();
    previous = performance.now();
    elapsed = 0;
    panel();
  }

  function toggle() {
    if (round.over) choose(round.mode);
    else setPaused(!paused);
  }

  function choose(mode: Mode) {
    round = createRound(mode);
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
    const scores = byId('scores');
    scores.replaceChildren();
    if (mode !== 'playground') {
      const volley = mode === 'volley';
      for (const id of volley ? [0, 2] : [0, 1, 2, 3]) {
        const label = document.createElement('b');
        label.style.setProperty('--swatch', volley ? (id ? '#ef4355' : '#5498ff') : '#' + colors[id].toString(16).padStart(6, '0'));
        if (volley && id) label.className = 'diamond';
        label.append(volley ? (id ? 'Rivals ' : 'Us ') : names[id] + ' ', document.createElement('span'));
        scores.append(label);
      }
    }
    setPaused(false);
    hud();
    draw(round);
  }

  function hud() {
    const { mode, remaining, players, notice, tick } = round;
    const time = Math.ceil(remaining / 60);
    const clock = mode === 'playground' ? 'Free play' : mode === 'volley' && !remaining && !round.over
      ? 'Last rally' : Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0');
    const goal = notice && tick < notice.until ? notice.text : goals[mode];
    if (byId('goal').textContent !== goal) byId('goal').textContent = goal;
    if (byId('clock').textContent !== clock) byId('clock').textContent = clock;
    byId('scores').querySelectorAll('span').forEach((value, i) => {
      const score = String(players[mode === 'volley' ? i * 2 : i].score);
      if (value.textContent !== score) value.textContent = score;
    });
  }

  function mute() {
    const muted = audio.mute();
    const label = muted ? 'Unmute' : 'Mute';
    byId('sound').title = label + ' (M)';
    byId('sound').setAttribute('aria-label', label);
    byId('waves').setAttribute('d', muted ? 'M16 9l6 6m0-6-6 6' : 'M16 8q4 4 0 8m3-11q6 7 0 14');
  }

  buttons.forEach((button, i) => button.onclick = () => choose(modes[i]));
  document.querySelectorAll('button').forEach(button => button.addEventListener('click', () => button.blur()));
  action.onclick = pauseButton.onclick = toggle;
  byId('reset').onclick = () => choose(round.mode);
  byId('sound').onclick = mute;
  window.addEventListener('blur', () => setPaused(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
  window.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const mode = modes[Number(event.key) - 1];
    if (mode) choose(mode);
    if (event.code === 'KeyR') choose(round.mode);
    if (event.code === 'KeyM') mute();
    if (event.code === 'Escape' && !round.over) toggle();
    if (event.code === 'Enter' && !(event.target instanceof HTMLButtonElement) && !overlay.hidden) toggle();
  });

  function frame(now: number) {
    const controller = input.poll(toggle);
    if (controller !== pad) {
      pad = controller;
      const hints = pad
        ? ['LS Move', 'RS Aim', 'LB Jump', 'RT Fire', 'LT Hook', 'Y Restart', 'RB Mode']
        : ['A/D Move', 'Space Double jump', 'Mouse Aim', 'LMB Fire', 'RMB Hook', 'R Restart', 'Esc Pause'];
      byId('controls').innerHTML = hints.map(h => {
        const index = h.indexOf(' ');
        return '<span><kbd>' + h.slice(0, index) + '</kbd>' + h.slice(index + 1) + '</span>';
      }).join('');
    }
    elapsed += Math.max(0, Math.min(100, now - previous));
    previous = now;
    if (!paused && !round.over && elapsed >= tickMs) {
      while (elapsed >= tickMs && !round.over) {
        const player = round.players[0];
        const hook = player.hook.phase;
        const score = player.score;
        step(round, input.read(player));
        audio.update(round, hook, score);
        elapsed -= tickMs;
      }
      draw(round);
      hud();
      if (round.over) panel();
    }
    requestAnimationFrame(frame);
  }
  choose('playground');
  requestAnimationFrame(frame);
}

void start().catch(error => {
  console.error(error);
  overlay.hidden = false;
  overlay.querySelector('h2')!.textContent = 'Could not load the arena';
  overlay.querySelector('p')!.textContent = 'Check that WebGL is enabled and reload the page.';
});
