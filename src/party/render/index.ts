import '@fontsource/fredoka/latin-700.css';
import type { Vec2 } from '@hookblast/physics';
import { Application, Container, Text } from 'pixi.js';
import type { Round } from '../sim/types';
import { FONT } from './callouts';
import type { CameraPlan } from './camera/plans';
import { View } from './camera/view';
import type { MotionChanges } from './motion';
import { Stage } from './stage';
import type { SeatLook } from './style';
import { createTextures } from './textures';

export { CHARACTERS, SEAT_LOOKS } from './style';
export type { CharacterId, SeatLook } from './style';
export type { CameraPlan } from './camera/plans';
export type { View } from './camera/view';
export type { MotionChanges } from './motion';

/** A picture bigger than this costs more than it shows. */
const MOST_PIXELS = 6e6;

/** In the world, or measured from the player it belongs to. */
export interface Crosshair extends Vec2 { fromPlayer?: boolean }

/** Where everybody on a mouse aims. Asked for once the camera has moved, so that it is right under the cursor. */
export type Aims = () => readonly (Crosshair | undefined)[] | undefined;

export interface PartyRenderer {
  /** Resets all effects for a new round. */
  start(round: Round, looks: SeatLook[]): void;
  /** Call once per simulation step, after it, so no event is missed. */
  observe(round: Round): void;
  /** Draw. `alpha` 0–1 interpolates between the previous and current step. `dt` is real seconds. */
  draw(round: Round, alpha: number, dt: number, aims?: Aims): void;
  /** How fast the simulation should run right now, 0–1: hit-stop and the final-knockout slow motion. */
  timeScale(): number;
  /** What is on screen: for the mouse, the sound and the panels on top. */
  readonly view: View;
  /**
   * `zoom` is for the follow camera, 1 showing 1920 × 1080 of the world or a little more. `camera` changes how the round is filmed, for
   * trying things out, and `motion` how speed shows. `grid` shows the tile lines, for building maps.
   */
  options: { shake: number; flashes: boolean; followCamera: boolean; zoom: number; camera?: Partial<CameraPlan>; motion?: MotionChanges; grid: boolean };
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
    app.init({ canvas, antialias: true, autoStart: false, preference: 'webgl' }),
    // Words are drawn to a canvas once and kept, so the font has to be in before the first one.
    document.fonts.load(`700 40px ${FONT}`).catch(() => []),
  ]);
  const textures = createTextures();
  const options: PartyRenderer['options'] = { shake: 1, flashes: true, followCamera: false, zoom: 1, grid: false };
  let stage: Stage | undefined;

  // Measured in world pixels at 100% zoom, from the middle, where the camera looks.
  const world = app.stage.addChild(new Container());
  const view = new View();
  let fitted = '';
  const fit = () => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const sharp = Math.min(devicePixelRatio, Math.sqrt(MOST_PIXELS / (clientWidth * clientHeight)));
    const wanted = [clientWidth, clientHeight, sharp].join();
    if (wanted === fitted) return;
    fitted = wanted;
    view.resize(clientWidth, clientHeight);
    const { width, height, scale } = view.pane;
    world.position.set(width / 2, height / 2);
    app.renderer.resize(width, height, scale * sharp);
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
    view,
    start(round, looks) {
      stage?.destroy();
      stage = new Stage(round, looks, textures, options, view);
      world.addChild(stage.view);
    },
    observe(round) {
      stage?.observe(round);
    },
    draw(round, alpha, dt, aims) {
      stage?.draw(round, alpha, dt, aims);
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
