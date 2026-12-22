import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../enemies';
import { TILE, TILE_SIZE, type LevelDefinition } from '../heist-types';
import type { BodyKind } from '../types';
import {
  createBossLevel,
  createRushLevel,
  createTrainingLevel,
  DEPTH_COUNT,
  generateVault,
  validateLevel,
} from './index';
import { BODY_ROOM, TURRET_OFFSET } from './placer';
import { canJumpReach, dropsOntoSpikes, JUMP_LIMIT, passableTiles } from './routes';
import { TileGrid } from './tile-grid';

function cloneLevel(level: LevelDefinition): LevelDefinition {
  return {
    ...level,
    tiles: new Uint8Array(level.tiles),
    playerSpawn: { ...level.playerSpawn },
    exit: level.exit ? { ...level.exit } : undefined,
    core: level.core ? { ...level.core } : undefined,
    enemies: level.enemies.map(enemy => ({
      ...enemy,
      position: { ...enemy.position },
      normal: enemy.normal ? { ...enemy.normal } : undefined,
    })),
    reinforcements: level.reinforcements.map(point => ({ ...point })),
    pickups: level.pickups.map(pickup => ({ ...pickup, position: { ...pickup.position } })),
    lasers: level.lasers.map(laser => ({ ...laser, from: { ...laser.from }, to: { ...laser.to } })),
    hints: level.hints.map(hint => ({ ...hint, area: { ...hint.area } })),
  };
}

describe('vault generation', () => {
  it('validates 300+ seeds across all 6 depths and heats 0-5 with zero failures or one-tile gaps', () => {
    const seeds = [388032, 32677, ...Array.from({ length: 300 }, (_, index) => 1001 + index * 7919)];
    // Warm up JIT before measuring steady-state timing.
    generateVault({ seed: 1, depth: 0, heat: 0 });
    const failures: string[] = [];
    const laserGemOverlaps: string[] = [];
    let totalMs = 0;
    let worstMs = 0;
    let count = 0;

    for (const seed of seeds) {
      for (let depth = 0; depth < DEPTH_COUNT; depth++) {
        const heat = (seed + depth) % 6;
        const start = performance.now();
        const level = generateVault({ seed, depth, heat });
        const elapsed = performance.now() - start;
        totalMs += elapsed;
        if (elapsed > worstMs) worstMs = elapsed;
        count++;

        const problems = validateLevel(level);
        if (problems.length > 0) {
          failures.push(`seed=${seed} depth=${depth} heat=${heat}: ${problems.join('; ')}`);
        }

        for (const laser of level.lasers) {
          const minX = Math.min(laser.from.x, laser.to.x);
          const maxX = Math.max(laser.from.x, laser.to.x);
          const minY = Math.min(laser.from.y, laser.to.y);
          const maxY = Math.max(laser.from.y, laser.to.y);
          for (const pickup of level.pickups) {
            const cx = Math.max(minX, Math.min(maxX, pickup.position.x));
            const cy = Math.max(minY, Math.min(maxY, pickup.position.y));
            const dx = pickup.position.x - cx;
            const dy = pickup.position.y - cy;
            if (dx * dx + dy * dy < TILE_SIZE * TILE_SIZE) {
              laserGemOverlaps.push(`seed=${seed} depth=${depth} ${pickup.kind}`);
            }
          }
        }
      }
    }

    const avgMs = totalMs / count;
    // Keep a generous sanity guard against regressions while verifying speed.
    expect(avgMs).toBeLessThan(25);
    expect(worstMs).toBeLessThan(100);
    expect(failures).toEqual([]);
    expect(laserGemOverlaps).toEqual([]);
  }, 60_000);

  it('is deterministic for the same seed, depth, and heat', () => {
    for (let depth = 0; depth < DEPTH_COUNT; depth++) {
      const options = { seed: 424242, depth, heat: depth % 6 };
      const first = generateVault(options);
      const second = generateVault(options);
      expect(second).toEqual(first);
    }
  });

  it('offers distinct weapon pickups across depths within every run seed', () => {
    for (let run = 0; run < 40; run++) {
      const seed = 9001 + run * 3571;
      const seen = new Set<string>();
      for (let depth = 0; depth < DEPTH_COUNT; depth++) {
        const level = generateVault({ seed, depth, heat: 0 });
        const weapons = level.pickups.filter(pickup => pickup.kind === 'weapon');
        if (depth <= 3) {
          expect(weapons).toHaveLength(1);
          const id = weapons[0].weapon;
          expect(id).toBeDefined();
          expect(seen.has(id!)).toBe(false);
          seen.add(id!);
        } else {
          expect(weapons).toHaveLength(0);
        }
      }
      expect(seen.size).toBe(4);
    }
  }, 30_000);
});

describe('boss, rush, and training levels', () => {
  it('validates boss levels across multiple seeds and heats and is deterministic', () => {
    for (let i = 0; i < 20; i++) {
      const options = { seed: 500 + i * 997, heat: i % 6 };
      const level = createBossLevel(options);
      expect(validateLevel(level)).toEqual([]);
      expect(createBossLevel(options)).toEqual(level);
    }
  });

  it('validates rush levels across multiple seeds and is deterministic', () => {
    for (let i = 0; i < 20; i++) {
      const options = { seed: 700 + i * 991 };
      const level = createRushLevel(options);
      expect(validateLevel(level)).toEqual([]);
      expect(level.enemies.every(enemy => enemy.kind === 'drone' || enemy.kind === 'crate')).toBe(true);
      const drones = level.enemies.filter(enemy => enemy.kind === 'drone').length;
      expect(drones).toBeGreaterThanOrEqual(6);
      expect(drones).toBeLessThanOrEqual(8);
      expect(createRushLevel(options)).toEqual(level);
    }
  });

  it('validates training level and is deterministic', () => {
    const first = createTrainingLevel();
    const second = createTrainingLevel();
    expect(validateLevel(first)).toEqual([]);
    expect(second).toEqual(first);
  });
});

describe('enemy placement constants', () => {
  it('gives every body kind at least its simulation radius in BODY_ROOM', () => {
    for (const kind of Object.keys(BODY_ROOM) as BodyKind[]) {
      expect(BODY_ROOM[kind]).toBeGreaterThanOrEqual(ENEMIES[kind].radius);
    }
    expect(TURRET_OFFSET).toBeGreaterThanOrEqual(ENEMIES.turret.radius);
  });
});

describe('validateLevel negative tests', () => {
  const baseVault = generateVault({ seed: 1337, depth: 2, heat: 1 });
  const baseBoss = createBossLevel({ seed: 1337, heat: 1 });

  it('catches wrong tile count and unknown tile values', () => {
    const shortTiles = cloneLevel(baseVault);
    shortTiles.tiles = shortTiles.tiles.slice(0, -1);
    expect(validateLevel(shortTiles)).toContain('tiles do not fill the grid');

    const badTile = cloneLevel(baseVault);
    badTile.tiles[badTile.columns + 1] = 99 as typeof TILE.steel;
    expect(validateLevel(badTile)).toContain('unknown tile');
  });

  it('catches open border, lone tile, and horizontal/vertical one-tile gaps', () => {
    const openBorder = cloneLevel(baseVault);
    openBorder.tiles[5] = TILE.empty;
    expect(validateLevel(openBorder).some(p => p.startsWith('open border'))).toBe(true);

    // Find an open 5x5 region to carve synthetic lone tile and one-tile gaps.
    const findOpen5x5 = (level: LevelDefinition): [number, number] => {
      for (let r = 3; r < level.rows - 3; r++) {
        for (let c = 3; c < level.columns - 3; c++) {
          let ok = true;
          for (let dr = -2; dr <= 2 && ok; dr++) {
            for (let dc = -2; dc <= 2 && ok; dc++) {
              if (level.tiles[(r + dr) * level.columns + (c + dc)] !== TILE.empty) ok = false;
            }
          }
          if (ok) return [c, r];
        }
      }
      throw new Error('no open 5x5 region found');
    };

    const [cx, cy] = findOpen5x5(baseVault);

    const loneTile = cloneLevel(baseVault);
    loneTile.tiles[cy * loneTile.columns + cx] = TILE.steel;
    expect(validateLevel(loneTile).some(p => p.startsWith('lone tile'))).toBe(true);

    const hGap = cloneLevel(baseVault);
    hGap.tiles[cy * hGap.columns + (cx - 1)] = TILE.steel;
    hGap.tiles[cy * hGap.columns + (cx + 1)] = TILE.steel;
    expect(validateLevel(hGap).some(p => p.startsWith('one-tile gap'))).toBe(true);

    const vGap = cloneLevel(baseVault);
    vGap.tiles[(cy - 1) * vGap.columns + cx] = TILE.steel;
    vGap.tiles[(cy + 1) * vGap.columns + cx] = TILE.steel;
    expect(validateLevel(vGap).some(p => p.startsWith('one-tile gap'))).toBe(true);
  });

  it('catches blocked spawn, core, exit, and missing core/exit', () => {
    const blockedSpawn = cloneLevel(baseVault);
    const sx = Math.floor(blockedSpawn.playerSpawn.x / TILE_SIZE);
    const sy = Math.floor(blockedSpawn.playerSpawn.y / TILE_SIZE);
    blockedSpawn.tiles[sy * blockedSpawn.columns + sx] = TILE.steel;
    expect(validateLevel(blockedSpawn).some(p => p.startsWith('spawn is blocked'))).toBe(true);

    const blockedCore = cloneLevel(baseVault);
    const coreX = Math.floor(blockedCore.core!.x / TILE_SIZE);
    const coreY = Math.floor(blockedCore.core!.y / TILE_SIZE);
    blockedCore.tiles[coreY * blockedCore.columns + coreX] = TILE.steel;
    expect(validateLevel(blockedCore).some(p => p.startsWith('core is blocked'))).toBe(true);

    const blockedExit = cloneLevel(baseVault);
    const ex = Math.floor((blockedExit.exit!.x + TILE_SIZE) / TILE_SIZE);
    const ey = Math.floor((blockedExit.exit!.y + TILE_SIZE) / TILE_SIZE);
    blockedExit.tiles[ey * blockedExit.columns + ex] = TILE.steel;
    expect(validateLevel(blockedExit)).toContain('exit is blocked');

    const noCore = cloneLevel(baseVault);
    noCore.core = undefined;
    expect(validateLevel(noCore)).toContain('no core or exit');
  });

  it('catches pickup count, weapon mismatch, and parSeconds faults', () => {
    const badWeapon = cloneLevel(baseVault);
    badWeapon.pickups.push({ kind: 'weapon', position: { ...badWeapon.playerSpawn } });
    expect(validateLevel(badWeapon).some(p => p.includes('weapon pickup with weapon'))).toBe(true);
    expect(validateLevel(badWeapon)).toContain('too many weapons');

    const fewGems = cloneLevel(baseVault);
    fewGems.pickups = fewGems.pickups.filter(p => p.kind !== 'gem');
    expect(validateLevel(fewGems)).toContain('0 gems');

    const noPar = cloneLevel(baseVault);
    noPar.parSeconds = 0;
    expect(validateLevel(noPar)).toContain('no par');
  });

  it('catches enemy placement, near-start, turret normal, and reinforcement faults', () => {
    const nearStart = cloneLevel(baseVault);
    nearStart.enemies.push({ kind: 'bruiser', position: { ...nearStart.playerSpawn } });
    expect(validateLevel(nearStart).some(p => p.includes('near the start'))).toBe(true);

    const badTurret = cloneLevel(baseVault);
    badTurret.enemies.push({ kind: 'turret', position: { ...badTurret.core! } });
    expect(validateLevel(badTurret)).toContain('turret without a normal');

    const offWallTurret = cloneLevel(baseVault);
    offWallTurret.enemies.push({ kind: 'turret', position: { ...offWallTurret.core! }, normal: { x: 0, y: 1 } });
    expect(validateLevel(offWallTurret)).toContain('turret off its wall');

    const fewReinforcements = cloneLevel(baseVault);
    fewReinforcements.reinforcements = fewReinforcements.reinforcements.slice(0, 2);
    expect(validateLevel(fewReinforcements)).toContain('too few reinforcement points');
  });

  it('catches invalid lasers', () => {
    const badLaser = cloneLevel(baseVault);
    badLaser.lasers.push({
      from: { x: TILE_SIZE * 2, y: TILE_SIZE * 2 },
      to: { x: TILE_SIZE * 5, y: TILE_SIZE * 6 },
      periodSeconds: 2,
      onSeconds: 1.5,
      offsetSeconds: 0,
    });
    const problems = validateLevel(badLaser);
    expect(problems).toContain('slanted laser');
    expect(problems).toContain('laser leaves no time to pass');
  });

  it('catches sealed route and missing shortcut on vaults', () => {
    const sealed = cloneLevel(baseVault);
    // Wall off the core horizontally and vertically.
    const cx = Math.floor(sealed.core!.x / TILE_SIZE);
    const cy = Math.floor(sealed.core!.y / TILE_SIZE);
    for (let dc = -4; dc <= 4; dc++) {
      sealed.tiles[(cy - 4) * sealed.columns + cx + dc] = TILE.steel;
      sealed.tiles[(cy + 4) * sealed.columns + cx + dc] = TILE.steel;
    }
    for (let dr = -4; dr <= 4; dr++) {
      sealed.tiles[(cy + dr) * sealed.columns + cx - 4] = TILE.steel;
      sealed.tiles[(cy + dr) * sealed.columns + cx + 4] = TILE.steel;
    }
    expect(validateLevel(sealed)).toContain('no open route between door and core');

    const noShortcut = cloneLevel(baseVault);
    // Turn all brittle/TNT/safe tiles into steel so smashing gives no shortcut.
    for (let i = 0; i < noShortcut.tiles.length; i++) {
      if (noShortcut.tiles[i] === TILE.brittle || noShortcut.tiles[i] === TILE.tnt || noShortcut.tiles[i] === TILE.safe) {
        noShortcut.tiles[i] = TILE.steel;
      }
    }
    expect(validateLevel(noShortcut)).toContain('no shortcut worth smashing');
  });

  it('catches boss-specific faults (missing warden, open exit, sealed exit)', () => {
    const noWarden = cloneLevel(baseBoss);
    noWarden.enemies = noWarden.enemies.filter(e => e.kind !== 'warden');
    expect(validateLevel(noWarden)).toContain('needs one warden');

    const openExit = cloneLevel(baseBoss);
    for (let i = 0; i < openExit.tiles.length; i++) {
      if (openExit.tiles[i] === TILE.brittle || openExit.tiles[i] === TILE.tnt) {
        openExit.tiles[i] = TILE.empty;
      }
    }
    expect(validateLevel(openExit)).toContain('the way out is not closed');

    const sealedExit = cloneLevel(baseBoss);
    for (let i = 0; i < sealedExit.tiles.length; i++) {
      if (sealedExit.tiles[i] === TILE.brittle || sealedExit.tiles[i] === TILE.tnt) {
        sealedExit.tiles[i] = TILE.steel;
      }
    }
    expect(validateLevel(sealedExit)).toContain('the way out is missing or too short');
  });

  it('catches unreachable pickups, enemies, and reinforcements, plus overlapping enemies', () => {
    // Carve a sealed 7x7 pocket inside solid steel (or surround an empty spot with steel) in baseVault.
    const pocket = cloneLevel(baseVault);
    // Build a sealed 5x5 empty room surrounded by steel in the top-left corner area (rows 2..8, cols 2..8).
    for (let r = 2; r <= 8; r++) {
      for (let c = 2; c <= 8; c++) {
        const edge = r === 2 || r === 8 || c === 2 || c === 8;
        pocket.tiles[r * pocket.columns + c] = edge ? TILE.steel : TILE.empty;
      }
    }
    const trapped = { x: 5.5 * TILE_SIZE, y: 5.5 * TILE_SIZE };

    const trappedPickup = cloneLevel(pocket);
    trappedPickup.pickups.push({ kind: 'gem', position: trapped });
    expect(validateLevel(trappedPickup).some(p => p.startsWith('gem is unreachable'))).toBe(true);

    const trappedEnemy = cloneLevel(pocket);
    trappedEnemy.enemies.push({ kind: 'drone', position: trapped });
    expect(validateLevel(trappedEnemy).some(p => p.startsWith('drone is unreachable'))).toBe(true);

    const trappedReinf = cloneLevel(pocket);
    trappedReinf.reinforcements.push(trapped);
    expect(validateLevel(trappedReinf).some(p => p.startsWith('reinforcement is unreachable'))).toBe(true);

    const overlap = cloneLevel(baseVault);
    const firstEnemy = overlap.enemies[0];
    overlap.enemies.push({ kind: 'drone', position: { x: firstEnemy.position.x + 5, y: firstEnemy.position.y } });
    expect(validateLevel(overlap).some(p => p.includes('overlap'))).toBe(true);
  });

  it('forfeits ground jump when falling into ungrounded air and detects diagonal drops onto spikes', () => {
    // Build a 20x25 room: standing ledge at left (row 5), deep drop to ungrounded air (row 16),
    // and a target ledge 7 tiles above the drop (row 9) on the right — reachable only if falling wrongly kept ground jump.
    const cols = 20;
    const rows = 25;
    const tiles = new Uint8Array(cols * rows).fill(TILE.empty);
    for (let c = 0; c < cols; c++) {
      tiles[c] = TILE.steel;
      tiles[(rows - 1) * cols + c] = TILE.steel;
    }
    for (let r = 0; r < rows; r++) {
      tiles[r * cols] = TILE.steel;
      tiles[r * cols + cols - 1] = TILE.steel;
    }
    // Start ledge on left at row 7, columns 1..5.
    for (let c = 1; c <= 5; c++) tiles[7 * cols + c] = TILE.steel;
    // Wall dividing left and right from row 1 to row 14 at column 9, forcing a fall below row 14 to cross.
    for (let r = 1; r <= 14; r++) tiles[r * cols + 9] = TILE.steel;
    // Target ledge on right at row 10, columns 13..18 (7 tiles above the bottom of the divider at row 17).
    for (let c = 13; c <= 18; c++) tiles[10 * cols + c] = TILE.steel;
    // Floor at bottom is spikes so landing there doesn't reset jump.
    for (let c = 1; c < cols - 1; c++) tiles[(rows - 2) * cols + c] = TILE.spikes;

    const grid = new TileGrid(cols, rows, tiles);
    const passable = passableTiles(grid);
    const start = 5 * cols + 3; // standing on left ledge (row 5, floor at row 7)
    const goal = 8 * cols + 15; // standing on right ledge (row 8, floor at row 10)
    expect(canJumpReach(grid, start, passable, goal, JUMP_LIMIT)).toBe(false);

    // Diagonal downward path of 6+ steps ending above spikes must be flagged by dropsOntoSpikes.
    const diagPath = [4 * cols + 4, 5 * cols + 5, 6 * cols + 6, 7 * cols + 7, 8 * cols + 8, 9 * cols + 9, 10 * cols + 10];
    expect(dropsOntoSpikes(grid, { path: diagPath, length: 6 * TILE_SIZE })).toBe(true);
  });

  it('catches boss way out needing an impossible climb', () => {
    const tallExit = cloneLevel(baseBoss);
    // Raise the exit high up in the boss escape hall so it can't be jumped to without a ledge.
    tallExit.exit = { ...tallExit.exit!, y: TILE_SIZE * 2 };
    // Clear steel around the raised exit so it's open but unreachable by jump.
    const ex0 = Math.floor(tallExit.exit.x / TILE_SIZE) - 1;
    const ex1 = Math.floor((tallExit.exit.x + tallExit.exit.width) / TILE_SIZE) + 1;
    for (let r = 1; r < tallExit.rows - 2; r++) {
      for (let c = Math.max(1, ex0); c <= Math.min(tallExit.columns - 2, ex1); c++) {
        if (tallExit.tiles[r * tallExit.columns + c] === TILE.steel) {
          tallExit.tiles[r * tallExit.columns + c] = TILE.empty;
        }
      }
    }
    expect(validateLevel(tallExit)).toContain('boss way out needs a climb nothing helps with');
  });
});
