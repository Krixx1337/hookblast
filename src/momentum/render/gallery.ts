import {
  TILE,
  TILE_SIZE,
  type Body,
  type Bolt,
  type HeistEvent,
  type HeistState,
  type HeistWorld,
  type LaserState,
  type LevelDefinition,
  type Outcome,
  type Pickup,
  type PlayerState,
  type Shell,
  type ThemeId,
  type Vec2,
  type Vortex,
} from '@hookblast/momentum';
import { GameRenderer, type RenderInput } from './index';
import { THEMES } from './themes';

const COLS = 56;
const ROWS = 30;
const S = TILE_SIZE;
const THEME_IDS = Object.keys(THEMES) as ThemeId[];

interface GalleryWorld {
  world: HeistWorld;
  tiles: Uint8Array;
  state: HeistState;
  player: PlayerState;
  bodies: Body[];
  tntTile: number;
  brittleTiles: number[];
}

function buildShowcase(theme: ThemeId, collapseOn: boolean): GalleryWorld {
  const tiles = new Uint8Array(COLS * ROWS);
  const set = (c: number, r: number, t: number) => {
    if (c >= 0 && r >= 0 && c < COLS && r < ROWS) tiles[r * COLS + c] = t;
  };

  // Outer steel shell.
  for (let c = 0; c < COLS; c += 1) {
    for (let r = 0; r < 2; r += 1) set(c, r, TILE.steel);
    for (let r = ROWS - 2; r < ROWS; r += 1) set(c, r, TILE.steel);
  }
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < 2; c += 1) set(c, r, TILE.steel);
    for (let c = COLS - 2; c < COLS; c += 1) set(c, r, TILE.steel);
  }

  // Mid platform and showcase ledges.
  for (let c = 8; c < 48; c += 1) set(c, 22, TILE.steel);
  for (let c = 14; c < 22; c += 1) set(c, 15, TILE.steel);
  for (let c = 34; c < 44; c += 1) set(c, 15, TILE.steel);

  // Brittle wall for the bruiser's charge lane to pierce.
  const brittleTiles: number[] = [];
  for (let r = 18; r <= 21; r += 1) {
    set(30, r, TILE.brittle);
    set(31, r, TILE.brittle);
    brittleTiles.push(r * COLS + 30, r * COLS + 31);
  }

  // Safes, TNT, spikes, bouncers.
  set(24, 21, TILE.safe);
  set(25, 21, TILE.safe);
  set(26, 21, TILE.tnt);
  set(27, 21, TILE.tnt);
  const tntTile = 21 * COLS + 26;

  set(18, 22, TILE.spikes);
  set(19, 22, TILE.spikes);
  set(20, 22, TILE.bouncer);
  set(21, 22, TILE.bouncer);

  // Turret mounting block.
  for (let r = 9; r <= 12; r += 1) set(42, r, TILE.steel);

  const corePos: Vec2 = { x: 18 * S, y: 12 * S };
  const exitRect = { x: 44 * S, y: 18 * S, width: 3 * S, height: 4 * S };
  const playerPos: Vec2 = { x: 26 * S, y: 14 * S };

  const coreDistance = new Float32Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      coreDistance[r * COLS + c] = Math.hypot((c - 8) * S, (r - 15) * S);
    }
  }

  const turretSpawnPos: Vec2 = { x: 41.5 * S, y: 11 * S };
  const level: LevelDefinition = {
    kind: 'vault',
    name: `Gallery (${theme})`,
    theme,
    columns: COLS,
    rows: ROWS,
    tiles,
    playerSpawn: playerPos,
    core: corePos,
    exit: exitRect,
    enemies: [
      { kind: 'turret', position: turretSpawnPos, normal: { x: -1, y: 0 } },
    ],
    reinforcements: [],
    pickups: [],
    lasers: [],
    hints: [],
    parSeconds: 60,
  };

  const player: PlayerState = {
    position: { ...playerPos },
    velocity: { x: 420, y: -120 },
    aim: { x: 0.9, y: -0.4 },
    grounded: false,
    weapon: 'grenade',
    reload: { grenade: 0.65, shotgun: 1, gatling: 1, vortex: 1, blink: 1 },
    hook: { phase: 'attached', position: { x: 21 * S, y: 15 * S } },
    slamming: true,
    airTime: 0.5,
    alive: true,
  };

  const bodies: Body[] = [
    { id: 1, kind: 'drone', radius: 20, mass: 1, maxHealth: 20, position: { x: 15 * S, y: 19 * S }, velocity: { x: 0, y: 0 }, health: 20, held: false, owned: 0, phase: 'idle', phaseProgress: 0, facing: 1 },
    { id: 2, kind: 'crate', radius: 16, mass: 1, maxHealth: 20, position: { x: 17 * S, y: 20.5 * S }, velocity: { x: 320, y: -60 }, health: 20, held: false, owned: 1.1, phase: 'idle', phaseProgress: 0, facing: 1 },
    { id: 3, kind: 'popper', radius: 24, mass: 1, maxHealth: 20, position: { x: 22 * S, y: 12 * S }, velocity: { x: 0, y: 0 }, health: 20, held: false, owned: 0, phase: 'windup', phaseProgress: 0.65, facing: 1 },
    { id: 4, kind: 'turret', radius: 18, mass: 99, maxHealth: 40, position: { ...turretSpawnPos }, velocity: { x: 0, y: 0 }, health: 40, held: false, owned: 0, phase: 'windup', phaseProgress: 0.9, facing: -1, aim: { x: -0.95, y: 0.2 } },
    { id: 5, kind: 'bruiser', radius: 28, mass: 4, maxHealth: 120, position: { x: 28 * S, y: 20.5 * S }, velocity: { x: 0, y: 0 }, health: 75, held: false, owned: 0, phase: 'windup', phaseProgress: 0.7, facing: 1 },
    { id: 6, kind: 'hunter', radius: 22, mass: 1, maxHealth: 30, position: { x: 36 * S, y: 12 * S }, velocity: { x: -240, y: 90 }, health: 30, held: false, owned: 0, phase: 'idle', phaseProgress: 0, facing: -1 },
    { id: 7, kind: 'warden', radius: 74, mass: 12, maxHealth: 600, position: { x: 38 * S, y: 19 * S }, velocity: { x: 0, y: 0 }, health: 360, held: false, owned: 0, phase: 'idle', phaseProgress: 0, facing: -1 },
  ];

  const pickups: Pickup[] = [
    { id: 1, kind: 'gem', position: { x: 15 * S, y: 13.5 * S } },
    { id: 2, kind: 'heart', position: { x: 17 * S, y: 13.5 * S } },
    { id: 3, kind: 'weapon', weapon: 'blink', position: { x: 19.5 * S, y: 13.8 * S } },
  ];

  const bolts: Bolt[] = [
    { id: 1, position: { x: 34 * S, y: 13 * S }, velocity: { x: -460, y: 80 } },
  ];

  const shells: Shell[] = [
    { id: 1, weapon: 'grenade', position: { x: 29 * S, y: 12.5 * S }, velocity: { x: 520, y: -140 } },
    { id: 2, weapon: 'blink', position: { x: 31 * S, y: 11.5 * S }, velocity: { x: 640, y: -40 } },
  ];

  const vortices: Vortex[] = [
    { id: 1, position: { x: 33 * S, y: 18 * S }, radius: 95, progress: 0.62 },
  ];

  const lasers: LaserState[] = [
    { from: { x: 14 * S, y: 16 * S }, to: { x: 14 * S, y: 22 * S }, phase: 'on' },
    { from: { x: 16 * S, y: 16 * S }, to: { x: 16 * S, y: 22 * S }, phase: 'warn' },
    { from: { x: 18 * S, y: 16 * S }, to: { x: 18 * S, y: 22 * S }, phase: 'off' },
  ];

  const state: HeistState = {
    phase: collapseOn ? 'escape' : 'break-in',
    time: 0,
    phaseTime: 0,
    health: 3,
    maxHealth: 4,
    invulnerable: 0,
    loot: 420,
    gemsFound: 3,
    hasCore: collapseOn,
    overdrive: collapseOn,
    alarm: 0,
    collapse: collapseOn ? { front: 430, gap: 260 } : undefined,
    exitOpen: true,
    boss: { bodyId: 7, health: 360, maxHealth: 600, phase: 2 },
    hits: 0,
  };

  const world: HeistWorld = {
    level,
    tick: 1,
    player,
    weapons: ['grenade', 'shotgun', 'gatling', 'vortex', 'blink'],
    tiles,
    coreDistance: collapseOn ? coreDistance : undefined,
    bodies,
    shells,
    vortices,
    pickups,
    bolts,
    lasers,
    state,
    guide: { x: 0.94, y: 0.34 },
    stats: { chain: 4, bestChain: 4, kills: 4, topSpeed: 980, longestAirTime: 3 },
    previewHook: () => ({ position: { x: 34 * S, y: 15 * S } }),
    step: () => [],
  };

  return { world, tiles, state, player, bodies, tntTile, brittleTiles };
}

async function boot(): Promise<void> {
  const stage = document.getElementById('stage')!;
  const renderer = await GameRenderer.create(stage);
  const params = new URLSearchParams(window.location.search);

  let theme: ThemeId = (THEME_IDS.includes(params.get('theme') as ThemeId) ? params.get('theme') : 'depot') as ThemeId;
  let collapseOn = params.get('collapse') === '1';
  let idleOn = params.get('idle') === '1';
  let outroKind = (params.get('outro') as Outcome | 'none' | null) ?? 'none';

  const themeSelect = document.getElementById('theme') as HTMLSelectElement;
  for (const id of THEME_IDS) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = id;
    option.selected = id === theme;
    themeSelect.appendChild(option);
  }

  const outroSelect = document.getElementById('outro') as HTMLSelectElement;
  outroSelect.value = outroKind;

  const collapseButton = document.getElementById('toggle-collapse') as HTMLButtonElement;
  const idleButton = document.getElementById('toggle-idle') as HTMLButtonElement;

  let showcase = buildShowcase(theme, collapseOn);

  const rebuild = () => {
    showcase = buildShowcase(theme, collapseOn);
    if (!idleOn) {
      renderer.startLevel(showcase.world);
      renderer.afterTick(
        showcase.world,
        [{ type: 'tnt-lit', position: { x: 26.5 * S, y: 21.5 * S }, tile: showcase.tntTile }, { type: 'aim-lock', position: { x: 41.5 * S, y: 11 * S }, bodyId: 4 }],
        { speed: 500, fallSpeed: 0 },
      );
      if (outroKind !== 'none') renderer.outro(outroKind);
    }
    collapseButton.textContent = `Collapse: ${collapseOn ? 'ON' : 'OFF'}`;
    collapseButton.classList.toggle('active', collapseOn);
    idleButton.textContent = `Idle: ${idleOn ? 'ON' : 'OFF'}`;
    idleButton.classList.toggle('active', idleOn);
  };

  const emit = (events: HeistEvent[]) => {
    if (idleOn) return;
    renderer.afterTick(showcase.world, events, { speed: 920, fallSpeed: 0 });
  };

  themeSelect.addEventListener('change', () => {
    theme = themeSelect.value as ThemeId;
    rebuild();
  });
  outroSelect.addEventListener('change', () => {
    outroKind = outroSelect.value as Outcome | 'none';
    rebuild();
  });
  collapseButton.addEventListener('click', () => {
    collapseOn = !collapseOn;
    rebuild();
  });
  idleButton.addEventListener('click', () => {
    idleOn = !idleOn;
    rebuild();
  });

  document.getElementById('fx-boom')!.addEventListener('click', () => emit([{ type: 'explosion', position: { x: 28 * S, y: 15 * S }, radius: 170 }]));
  document.getElementById('fx-break')!.addEventListener('click', () => emit([{
    type: 'tiles-broken', position: { x: 30 * S, y: 19.5 * S }, tiles: showcase.brittleTiles.slice(0, 4),
    was: [TILE.brittle, TILE.brittle, TILE.brittle, TILE.brittle], direction: { x: 1, y: 0 }, cause: 'hit',
  }]));
  document.getElementById('fx-core')!.addEventListener('click', () => emit([{ type: 'core-grabbed', position: { ...showcase.player.position } }]));
  document.getElementById('fx-blink')!.addEventListener('click', () => emit([{
    type: 'blink', position: { x: 22 * S, y: 14 * S }, to: { ...showcase.player.position },
  }]));
  document.getElementById('fx-bolt')!.addEventListener('click', () => emit([{
    type: 'relic', effect: 'lightning', position: { ...showcase.player.position }, to: { x: 36 * S, y: 12 * S },
  }]));
  document.getElementById('fx-hurt')!.addEventListener('click', () => emit([{
    type: 'hurt', position: { ...showcase.player.position }, cause: 'contact', health: 2,
  }]));
  document.getElementById('fx-loot')!.addEventListener('click', () => emit([{
    type: 'loot', position: { x: showcase.player.position.x + 24, y: showcase.player.position.y - 30 }, amount: 150,
  }]));

  const input: RenderInput = { aim: { x: 1, y: -0.2 }, aimOffset: { x: 160, y: -40 }, cursorFree: true, kind: 'keyboard' };
  window.addEventListener('pointermove', (event) => {
    const dx = event.clientX - renderer.playerScreen.x;
    const dy = event.clientY - renderer.playerScreen.y;
    const len = Math.hypot(dx, dy) || 1;
    input.aim.x = dx / len;
    input.aim.y = dy / len;
    input.aimOffset!.x = dx;
    input.aimOffset!.y = dy;
  });

  rebuild();

  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (idleOn) {
      renderer.renderIdle(dt);
    } else {
      renderer.render(showcase.world, input, 1, dt);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

void boot();
