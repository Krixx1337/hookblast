import type { State } from '../sim/state';
import { refreshTerrain } from '../sim/terrain';
import type { Block, Round } from '../sim/types';

interface Scene {
  tick: number;
  /** Changes when floor breaks or grows back. */
  broken: number;
  view: State;
}

const scenes = new WeakMap<Round, Scene>();
const originals = new WeakMap<Round, Round>();

/**
 * The round with neighbouring blocks joined into big ones, and broken ones left out. It means the
 * same to a body, a shot or a hook, and is far cheaper to think about than hundreds of tiles. It stays
 * the same object all round, so it can key a cache.
 */
export function viewOf(round: Round): State {
  let scene = scenes.get(round);
  if (scene?.tick === round.tick) return scene.view;
  const broken = brokenIn(round);
  const moving = round.blocks.some(({ velocity }) => velocity);
  if (scene && scene.broken === broken && !moving) {
    scene.tick = round.tick;
    Object.assign(scene.view, round, { blocks: scene.view.blocks });
    return scene.view;
  }
  const view = Object.assign(scene?.view ?? {}, round, { blocks: join(round.blocks) }) as State;
  refreshTerrain(view);
  originals.set(view, round);
  scenes.set(round, scene = { tick: round.tick, broken, view });
  return view;
}

/** The round behind a view, tiles and all. A round is its own. */
export const originalOf = (view: Round): Round => originals.get(view) ?? view;

/** Which picture of the floor this is: it changes whenever something breaks or grows back. */
export const versionOf = (view: Round): number => scenes.get(originals.get(view)!)!.broken;

/** The separate tiles behind a view. */
export const tilesOf = (view: Round): readonly Block[] => originals.get(view)!.blocks;

/** A number that changes whenever a block breaks or grows back. */
const brokenIn = ({ blocks }: Round): number => blocks.reduce((sum, block) => (block.broken ? sum + block.id + 1e6 : sum), 0);

/** Join tiles into rows, then equal rows into slabs. */
function join(blocks: readonly Block[]): Block[] {
  const loose = blocks.filter(({ broken, kind }) => !broken && kind === 'weight');
  const tiles = blocks.filter(({ broken, kind }) => !broken && kind !== 'weight');
  const alike = (a: Block, b: Block) => a.kind === b.kind && a.velocity?.x === b.velocity?.x && a.velocity?.y === b.velocity?.y;
  const rows: Block[] = [];
  for (const tile of tiles.sort((a, b) => a.y - b.y || a.height - b.height || a.x - b.x)) {
    const last = rows.at(-1);
    if (last && last.y === tile.y && last.height === tile.height && Math.abs(last.x + last.width - tile.x) < 0.5 && alike(last, tile)) last.width = tile.x + tile.width - last.x;
    else rows.push({ ...tile });
  }
  const slabs: Block[] = [];
  for (const row of rows.sort((a, b) => a.x - b.x || a.width - b.width || a.y - b.y)) {
    const last = slabs.at(-1);
    if (last && last.x === row.x && last.width === row.width && Math.abs(last.y + last.height - row.y) < 0.5 && alike(last, row)) last.height = row.y + row.height - last.y;
    else slabs.push(row);
  }
  return [...slabs, ...loose];
}
