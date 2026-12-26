/**
 * Films a round for the README, one frame at a time, so a take looks the same on any computer. `build.mjs` opens this page
 * and drives it. The rounds come from their seed, as in `scout.ts`; only the camera is ours.
 */
import { createPartyRenderer, SEAT_LOOKS } from '../../src/party/render';
import { CLIPS, DUCK, open, REEL, WALL, type Take } from './takes';

/** Frames before the take, so that trails, waves and faces are already going when it starts. */
const RUN_UP = 90;

const stageCanvas = document.querySelector<HTMLCanvasElement>('#set')!;

// Sparks and words are picked by chance. For a film they have to be the same every time.
let dice = 1;
Math.random = () => {
  dice = (dice * 48271) % 2147483647;
  return dice / 2147483647;
};

async function shoot(take: Take, width: number, height: number, every: number, send: (frame: string) => Promise<void>): Promise<number> {
  dice = take.seed + 7;
  stageCanvas.style.width = `${width}px`;
  stageCanvas.style.height = `${height}px`;
  const renderer = await createPartyRenderer(stageCanvas);
  renderer.options.shake = 0.5;
  const { from, seconds = 4, zoom = 1.8, follow = 0.55 } = take;
  const { round, advance } = open(take);
  const looks = SEAT_LOOKS.map((look, seat) => (take.person && !seat ? { ...look, tag: 'YOU' } : look));

  // Our own camera: at the action, leaning towards whoever is close to it, and never in a hurry.
  const at = { x: take.x, y: take.y };
  const show = renderer.view.show.bind(renderer.view);
  renderer.view.show = (_, __, offset) => show(at, zoom, offset);
  const lean = () => {
    const near = round.players.filter(({ out, position: { x, y } }) => !out && Math.abs(x - take.x) < 620 / zoom * 1.4 && Math.abs(y - take.y) < 420 / zoom * 1.4);
    if (!near.length) return;
    const mean = (key: 'x' | 'y') => near.reduce((sum, { position }) => sum + position[key], 0) / near.length;
    at.x += (take.x + (mean('x') - take.x) * follow - at.x) * 0.035;
    at.y += (take.y + (mean('y') - take.y) * follow * 0.6 - at.y) * 0.035;
  };

  renderer.start(round, looks);
  while (round.tick < from - RUN_UP) advance();
  renderer.start(round, looks);
  let owed = 0;
  const frame = () => {
    owed += renderer.timeScale();
    for (; owed >= 1; owed--) {
      advance();
      renderer.observe(round);
      lean();
    }
    renderer.draw(round, owed, 1 / 60);
  };
  while (round.tick < from) frame();
  let sent = 0;
  for (let i = 0; i < seconds * 60; i++) {
    frame();
    // Has to be in the same task as the drawing, or the picture is gone.
    if (i % every === 0) {
      await send(stageCanvas.toDataURL('image/png'));
      sent += 1;
    }
  }
  renderer.view.show = show;
  return sent;
}

Object.assign(window, { shoot, takes: { CLIPS, REEL, DUCK, WALL } });
