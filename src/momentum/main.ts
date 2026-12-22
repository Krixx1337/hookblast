import '@fontsource/chakra-petch/latin-600.css';
import './room.css';
import { createRun, newProfile, available } from '@hookblast/momentum';
import { bindKeyboardMouse, readPads } from './devices';
import { InputHub } from './input';
import { FixedLoop } from './loop';
import { GameRenderer } from './render';
import { DEFAULT_SETTINGS } from './shell/settings';

/** Stand-in until the shell's app flow exists: one heist after another, no menus, HUD or sound. */
async function start(host: HTMLElement): Promise<void> {
  const renderer = await GameRenderer.create(host);
  const hub = new InputHub();
  const loop = new FixedLoop();
  const newRun = () => createRun({
    mode: 'heist', seed: Math.floor(Math.random() * 2 ** 32), heat: 0, startWeapon: 'grenade', relicPool: available(newProfile()).relics,
  });
  let run = newRun();
  const startLevel = () => {
    const { world } = run;
    renderer.startLevel(world);
    hub.start(world.weapons, world.player.weapon, readPads());
    loop.reset();
  };
  bindKeyboardMouse({
    hub, canvas: renderer.canvas, playerScreen: renderer.playerScreen,
    settings: () => DEFAULT_SETTINGS, playing: () => true, onPause: () => hub.releaseAll(),
  });
  startLevel();

  const tick = () => {
    if (run.phase !== 'level') return;
    const { world } = run;
    const { x, y } = world.player.velocity;
    const events = run.step(hub.nextTick(world.player.weapon));
    hub.ownWeapons(world.weapons);
    renderer.afterTick(world, events, { speed: Math.hypot(x, y), fallSpeed: y });
  };
  let last: number | undefined;
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const elapsed = last === undefined ? 0 : Math.max(0, now - last) / 1000;
    last = now;
    hub.updatePads(readPads(), now / 1000);
    hub.keyboard.followCursor(renderer.playerScreen);
    const alpha = loop.advance(elapsed, tick);
    renderer.render(run.world, hub.active, alpha, Math.min(elapsed, 0.1));
    if (run.phase === 'level') return;
    if (run.phase === 'draft') run.choose(run.draft?.offers[0]?.id);
    else run = newRun();
    startLevel();
  };
  requestAnimationFrame(frame);
}

const host = document.getElementById('app');
if (!host) throw new Error('Missing #app');
start(host).catch((error: unknown) => {
  console.error(error);
  host.textContent = 'Hookblast could not start. This page needs WebGL.';
});
