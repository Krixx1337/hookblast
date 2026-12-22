import '@fontsource/fredoka/latin-700.css';
import { Application, Text, type Container } from 'pixi.js';
import { HEIGHT, WIDTH, type Round } from '../sim/types';
import { FONT } from './callouts';
import { Stage } from './stage';
import type { SeatLook } from './style';
import { createTextures } from './textures';

export { CHARACTERS, SEAT_LOOKS } from './style';
export type { CharacterId, SeatLook } from './style';

export interface PartyRenderer {
  /** Resets all effects for a new round. */
  start(round: Round, looks: SeatLook[]): void;
  /** Call once per simulation step, after it, so no event is missed. */
  observe(round: Round): void;
  /** Draw. `alpha` 0–1 interpolates between the previous and current step. `dt` is real seconds. */
  draw(round: Round, alpha: number, dt: number): void;
  /** How fast the simulation should run right now, 0–1: hit-stop and the final-knockout slow motion. */
  timeScale(): number;
  options: { shake: number; flashes: boolean };
  destroy(): void;
}

/** Everything else comes back by itself after a lost WebGL context. Words have to be painted again. */
function repaintWords(view: Container): void {
  if (view instanceof Text) view.style.update();
  view.children.forEach(repaintWords);
}

export async function createPartyRenderer(canvas: HTMLCanvasElement): Promise<PartyRenderer> {
  const app = new Application();
  await Promise.all([
    app.init({ canvas, width: WIDTH, height: HEIGHT, antialias: true, autoStart: false, preference: 'webgl' }),
    // Words are drawn to a canvas once and kept, so the font has to be in before the first one.
    document.fonts.load(`700 40px ${FONT}`).catch(() => []),
  ]);
  const textures = createTextures();
  const options = { shake: 1, flashes: true };
  let stage: Stage | undefined;

  // The arena stays 1280 × 720 units; only the number of pixels behind it follows the page.
  const fit = () => {
    const wanted = Math.max(1, Math.min(2, canvas.clientWidth * devicePixelRatio / WIDTH || 1));
    if (Math.abs(wanted - app.renderer.resolution) < 0.01) return;
    app.renderer.resize(WIDTH, HEIGHT, wanted);
    // Resizing wipes the canvas, and a paused game would stay black.
    app.render();
  };
  const watcher = new ResizeObserver(fit);
  watcher.observe(canvas);
  fit();
  const restored = () => repaintWords(app.stage);
  canvas.addEventListener('webglcontextrestored', restored);

  return {
    options,
    start(round, looks) {
      stage?.destroy();
      stage = new Stage(round, looks, textures, options);
      app.stage.addChild(stage.view);
    },
    observe(round) {
      stage?.observe(round);
    },
    draw(round, alpha, dt) {
      stage?.draw(round, alpha, dt);
      app.render();
    },
    timeScale: () => stage?.effects.warp.scale ?? 1,
    destroy() {
      watcher.disconnect();
      canvas.removeEventListener('webglcontextrestored', restored);
      stage?.destroy();
      app.destroy();
      for (const texture of Object.values(textures)) texture.destroy(true);
    },
  };
}
