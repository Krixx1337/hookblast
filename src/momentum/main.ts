import '@fontsource/chakra-petch/latin-600.css';
import './room.css';
import { DT, World } from '@hookblast/momentum';
import { AirMode, type AirStats } from './airMode';
import { RoomAudio, type CueContext } from './audio';
import { bindKeyboardMouse, pollGamepads } from './devices';
import { RoomHud } from './hud';
import { InputHub } from './input';
import { MotionTracker } from './interpolation';
import { FixedLoop } from './loop';
import { PlaytestRecorder, type PlaytestStats } from './playtest';
import { RoomRenderer } from './renderer';

const HIT_STOP_SECONDS = 0.05;

declare global {
  interface Window {
    __room?: { stats(): PlaytestStats & { air: AirStats } };
  }
}

/** Just reading this property throws when the browser blocks storage. */
function sessionStore(): Storage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

async function start(host: HTMLElement): Promise<void> {
  let world = new World();
  const tracker = new MotionTracker(world);
  const loop = new FixedLoop();
  const hub = new InputHub();
  const audio = new RoomAudio();
  const playtest = new PlaytestRecorder(sessionStore());
  const air = new AirMode(sessionStore());
  const renderer = new RoomRenderer();
  await renderer.init(host, world.room);
  const hud = new RoomHud(host);
  hud.setAir(air.label);
  const unlock = () => audio.unlock();
  bindKeyboardMouse({
    hub, canvas: renderer.app.canvas, playerScreen: renderer.playerScreen,
    onGesture: unlock, onTogglePanel: () => hud.togglePanel(),
  });

  const stats = () => ({ ...playtest.stats(), air: air.stats() });
  const restart = () => {
    world = new World();
    tracker.reset(world);
    renderer.reset();
    loop.reset();
    playtest.restart(hub.active.kind);
  };

  const tick = () => {
    const { velocity } = world.player;
    const speed = Math.hypot(velocity.x, velocity.y);
    const fallSpeed = velocity.y;
    let chain = world.stats.chain;
    const events = world.step({ ...hub.nextTick(world.player.weapon), looseAir: air.loose });
    tracker.afterTick(world, events);
    playtest.tick(world, events, hub.active.kind, hub.active.busy, DT);
    air.tick(hub.active.kind, playtest.playing, DT);
    for (const event of events) {
      // The world only reports the player's kills. Broken crates don't count, so they don't freeze.
      const chainKill = event.type === 'kill' && event.chain > chain;
      if (event.type === 'kill') chain = event.chain;
      else if (event.type === 'chain-lost') chain = 0;
      if (chainKill) loop.freeze(HIT_STOP_SECONDS);
      const context: CueContext = { speed, fallSpeed, chainKill };
      if (event.type === 'weapons-reloaded') hud.flashWeapons();
      renderer.handle(event, context, world);
      audio.play(event, context, world.player.position);
    }
  };

  let last: number | undefined;
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const elapsed = last === undefined ? 0 : Math.max(0, now - last) / 1000;
    last = now;
    pollGamepads(hub, unlock);
    if (hub.takeRestart()) restart();
    if (hub.takeAirToggle()) {
      air.toggle();
      hud.setAir(air.label);
    }
    const alpha = loop.advance(elapsed, tick);
    const dt = Math.min(elapsed, 0.1);
    renderer.render(world, tracker, hub.active, alpha, dt);
    hud.update(world, playtest.bestChain, hub.active.kind, hub.unsupportedPad, stats, dt);
  };
  document.addEventListener('visibilitychange', () => {
    // Coming back starts a fresh frame, so hidden time never reaches the simulation.
    last = undefined;
    hub.releaseAll();
  });
  window.addEventListener('pagehide', () => {
    playtest.save();
    air.save();
  });
  window.__room = { stats };
  requestAnimationFrame(frame);
}

const host = document.getElementById('app');
if (!host) throw new Error('Missing #app');
start(host).catch((error: unknown) => {
  console.error(error);
  host.textContent = 'The room could not start. This page needs WebGL.';
});
