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
    const seeds = [388032, ...Array.from({ length: 300 }, (_, index) => 1001 + index * 7919)];
    // Warm up JIT before measuring steady-state timing.
    generateVault({ seed: 1, depth: 0, heat: 0 });
    const failures: string[] = [];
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
      }
    }

    const avgMs = totalMs / count;
    // Keep a generous sanity guard against regressions while verifying speed.
    expect(avgMs).toBeLessThan(25);
    expect(worstMs).toBeLessThan(100);
    expect(failures).toEqual([]);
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
      expect(level.enemies.some(enemy => enemy.kind === 'bruiser')).toBe(true);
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
});
