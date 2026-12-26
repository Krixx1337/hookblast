/**
 * Makes every picture of the README from the game itself, into `docs/media/readme`.
 *
 *   npm i --no-save playwright opentype.js@1 && npx playwright install chromium
 *   node scripts/readme/build.mjs          everything
 *   node scripts/readme/build.mjs art      only the drawings, which takes seconds
 *   node scripts/readme/build.mjs cake     only the pictures with this in their name
 *
 * Films need ffmpeg with WebP, on the path or in FFMPEG. CHROME picks another browser.
 */
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const out = join(root, 'docs/media/readme');
const wanted = process.argv[2] ?? '';
const work = mkdtempSync(join(tmpdir(), 'readme-'));
mkdirSync(out, { recursive: true });

/** Every third tick, so 20 pictures a second. */
const EVERY = 3;
const run = promisify(execFile);
const ffmpeg = (...args) => run(process.env.FFMPEG ?? 'ffmpeg', ['-y', '-loglevel', 'error', ...args], { windowsHide: true });

const server = await createServer({ root, configFile: join(root, 'vite.config.ts'), server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/scripts/readme`;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });

try {
  const art = await browser.newPage();
  art.on('pageerror', (error) => { throw error; });
  await art.goto(`${base}/art.html`);
  await art.waitForFunction(() => 'draw' in window);
  const { hole, width, height } = await art.evaluate(() => window.FRAME);

  if (!wanted || wanted === 'art') for (const [name, svg] of Object.entries(await art.evaluate(() => window.draw()))) save(`${name}.svg`, svg);

  /** An SVG as a see-through PNG. */
  const print = async (svg, file, scale = 1) => {
    const [, w, h] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
    const page = await browser.newPage({ viewport: { width: Math.ceil(w), height: Math.ceil(h) }, deviceScaleFactor: scale });
    await page.setContent(`<body style="margin:0">${svg}`);
    await page.screenshot({ path: file, omitBackground: true });
    await page.close();
    return { w, h };
  };

  const film = async (take, w, h, scale = 1) => {
    const dir = mkdtempSync(join(work, `${take.mode}-`));
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
    let count = 0;
    await page.exposeFunction('send', (frame) => writeFileSync(join(dir, `${String(count++).padStart(4, '0')}.png`), Buffer.from(frame.split(',')[1], 'base64')));
    await page.goto(`${base}/film.html`);
    await page.waitForFunction(() => 'shoot' in window);
    await page.evaluate(([shot, sw, sh, every]) => window.shoot(shot, sw, sh, every, window.send), [take, w, h, EVERY]);
    await page.close();
    return dir;
  };

  /** Rounds the corners of a film, and puts the frame with the sign around it. */
  const dress = async (dir, mode, about, scale = 1) => {
    const [w, h] = [width * scale, height * scale];
    const [frame, mask, done] = [`${dir}-frame.png`, `${dir}-mask.png`, `${dir}-done`];
    const size = await print(await art.evaluate(([m, a, s]) => window.frame(m, a, s), [mode, about, scale]), frame);
    await print(`<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><path d="M0 0H${w}V${h}H0Z"/><rect x="-4" y="-4" width="${w + 8}" height="${h + 8}" rx="26" fill="white"/></svg>`, mask);
    mkdirSync(done);
    await ffmpeg('-i', join(dir, '%04d.png'), '-i', mask, '-i', frame, '-filter_complex',
      `[1]format=gray[m];[0]format=rgba[f];[f][m]alphamerge,pad=${size.w}:${size.h}:${hole}:${hole}:color=black@0[p];[p][2]overlay=format=rgb,format=rgba`, join(done, '%04d.png'));
    return done;
  };

  const encode = async (dir, name, quality) => {
    await ffmpeg('-framerate', String(60 / EVERY), '-i', join(dir, '%04d.png'), '-c:v', 'libwebp_anim', '-pix_fmt', 'yuva420p', '-quality', String(quality), '-compression_level', '4', '-loop', '0', '-an', join(out, `${name}.webp`));
    report(`${name}.webp`);
  };

  const stage = await browser.newPage();
  await stage.goto(`${base}/film.html`);
  await stage.waitForFunction(() => 'takes' in window);
  const { CLIPS, REEL, DUCK, WALL } = await stage.evaluate(() => window.takes);
  await stage.close();
  const asked = (name) => !wanted || (wanted !== 'art' && name.includes(wanted));

  await Promise.all([
    ...CLIPS.filter(({ mode }) => asked(mode)).map(async (take) => encode(await dress(await film(take, width, height), take.mode, 'all'), take.mode, 48)),
    asked('duck') && film(DUCK, width, height).then((dir) => dress(dir, 'dry', 'nothing')).then((dir) => encode(dir, 'duck', 48)),
    asked('reel') && (async () => {
      const all = join(work, 'reel');
      mkdirSync(all);
      const cuts = await Promise.all(REEL.map(async (take) => dress(await film(take, width * 1.25, height * 1.25), take.mode, 'name', 1.25)));
      let count = 1;
      for (const cut of cuts) for (const file of readdirSync(cut).sort()) renameSync(join(cut, file), join(all, `${String(count++).padStart(4, '0')}.png`));
      await encode(all, 'reel', 46);
    })(),
    asked('wall') && (async () => {
      const photos = await Promise.all(WALL.map(async (take) => {
        const dir = await film({ zoom: 3.6, follow: 0.95, ...take, seconds: take.seconds + 0.02 }, 480, 288, 1.5);
        const photo = readFileSync(join(dir, readdirSync(dir).sort().at(-1)));
        return { mode: take.mode, src: `data:image/png;base64,${photo.toString('base64')}` };
      }));
      const svg = await art.evaluate((list) => window.wall(list), photos);
      await print(svg, join(work, 'wall.png'), 1.6);
      await ffmpeg('-i', join(work, 'wall.png'), '-c:v', 'libwebp', '-pix_fmt', 'yuva420p', '-quality', '84', '-compression_level', '6', join(out, 'wall.webp'));
      report('wall.webp');
    })(),
  ]);
} finally {
  await browser.close();
  await server.close();
  rmSync(work, { recursive: true, force: true });
}

function save(name, content) {
  writeFileSync(join(out, name), content);
  report(name);
}

function report(name) {
  console.log(`${name.padEnd(18)} ${Math.round(statSync(join(out, name)).size / 1024)} KB`);
}
