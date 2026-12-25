import { emit, teamOf, type State } from './state';
import { free, terrainOf } from './terrain';
import { BODY_RADIUS, VOLLEY } from './tuning';
import type { Block, Round, Seat } from './types';

export const middleOf = ({ size }: Pick<Round, 'size'>): number => size.width / 2;

/** What a map is built on or closed off with. It never moves or breaks. */
const lasting = ({ kind, velocity, load }: Block): boolean => kind === 'solid' && !velocity && load === undefined;
/** Where the floor is on a map without one: as high as on the pitch. */
const USUAL = 88;

/** The top of the ground in the middle of the map: what goes on down to its bottom. Platforms don't. */
export function floorOf(round: Pick<Round, 'blocks' | 'size'>): number {
  const [middle, bottom] = [middleOf(round), round.size.height];
  let floor = Infinity;
  for (const block of round.blocks) {
    if (block.y > 0 && block.y < floor && block.y + block.height >= bottom && block.x <= middle && block.x + block.width >= middle && lasting(block)) floor = block.y;
  }
  return floor < Infinity ? floor : bottom - USUAL;
}

/** The underside of the roof in the middle of the map, or its top edge where it is open. */
export function roofOf(round: Pick<Round, 'blocks' | 'size'>): number {
  const middle = middleOf(round);
  let roof = 0;
  for (const block of round.blocks) {
    if (block.y <= 0 && block.x <= middle && block.x + block.width >= middle && lasting(block)) roof = Math.max(roof, block.y + block.height);
  }
  return roof;
}

/** Whether a spot is past the middle, seen from this player's side. */
export const beyond = (round: Pick<Round, 'size'>, x: number, seat: Seat): boolean => (x - middleOf(round)) * (teamOf(seat) ? -1 : 1) > 0;

/** Where shots end: nobody reaches over the net. */
export const outOfHalf = (round: Pick<Round, 'rules' | 'size'>, x: number, seat: Seat): boolean => round.rules.halves && beyond(round, x, seat);

/** Keeps everyone on their half. Whoever flies into the curtain above the net, or anywhere without one, bounces off. */
export function keepSides(round: State): void {
  const net = round.blocks.find(({ kind }) => kind === 'net') ?? { id: -1, x: middleOf(round), width: 0, y: Infinity };
  for (const player of round.players) {
    const { seat, position, velocity } = player;
    const x = teamOf(seat) ? Math.max(position.x, net.x + net.width + BODY_RADIUS) : Math.min(position.x, net.x - BODY_RADIUS);
    if (x === position.x) continue;
    const into = (position.x - x) * velocity.x > 0 ? Math.abs(velocity.x) : 0;
    const way = Math.sign(x - position.x);
    position.x = x;
    velocity.x = 0;
    // On a map without a net there may be a wall right there.
    free(terrainOf(round), player);
    if (position.y > net.y || into < VOLLEY.curtain.least) continue;
    velocity.x = way * into * VOLLEY.curtain.back;
    emit(round, { type: 'bounce', block: net.id, position: { x: x - way * BODY_RADIUS, y: position.y }, strength: into });
  }
}
