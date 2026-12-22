import type { Body, PlayerInput, PlayerState, Rect, RoomDefinition, RoomEvent, Vec2 } from './types';
import { World } from './world';

export const IDLE: PlayerInput = {
  moveX: 0, aim: { x: 1, y: 0 }, jump: false, fire: false, hook: false, aimAssist: false,
};
export const UP: Vec2 = { x: 0, y: -1 };
export const DOWN: Vec2 = { x: 0, y: 1 };
export const RIGHT: Vec2 = { x: 1, y: 0 };
export const FLOOR = 3000;

export type RoomChanges = Partial<RoomDefinition> & { blocks?: Rect[] };

/** A huge flat floor with its top at FLOOR and the player standing at x 0. */
export function flatRoom(extra: RoomChanges = {}): RoomDefinition {
  const { blocks = [], ...rest } = extra;
  return {
    name: 'test',
    width: 200000,
    height: 4000,
    fallY: 5000,
    solids: [{ x: -100000, y: FLOOR, width: 200000, height: 200 }, ...blocks],
    playerSpawn: { x: 0, y: FLOOR - 14 },
    droneSpawns: [],
    bruiserSpawns: [],
    crateSpawns: [],
    ...rest,
  };
}

export type InputAt = (tick: number, world: World) => Partial<PlayerInput>;

export function run(world: World, ticks: number, input: InputAt = () => ({})): RoomEvent[] {
  const events: RoomEvent[] = [];
  for (let tick = 0; tick < ticks; tick += 1) events.push(...world.step({ ...IDLE, ...input(tick, world) }));
  return events;
}

export function settled(room: RoomDefinition): World {
  const world = new World(room);
  run(world, 5);
  return world;
}

/** Sets up a situation directly. Rules themselves are always driven through step. */
export function launch(world: World, velocity: Vec2, position?: Vec2): void {
  const player: PlayerState = world.player;
  player.velocity = { ...velocity };
  if (position) player.position = { ...position };
}

export const speed = (value: { velocity: Vec2 }): number => Math.hypot(value.velocity.x, value.velocity.y);
export const gap = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
export const ofKind = (world: World, kind: Body['kind']): Body[] => world.bodies.filter((body) => body.kind === kind);

export function count(events: RoomEvent[], type: RoomEvent['type']): number {
  return events.filter((event) => event.type === type).length;
}

export function find<T extends RoomEvent['type']>(events: RoomEvent[], type: T): (RoomEvent & { type: T }) | undefined {
  return events.find((event): event is RoomEvent & { type: T } => event.type === type);
}

export function insideSolid(room: RoomDefinition, position: Vec2, halfSize: number): boolean {
  return room.solids.some((solid) => position.x + halfSize > solid.x && position.x - halfSize < solid.x + solid.width
    && position.y + halfSize > solid.y && position.y - halfSize < solid.y + solid.height);
}
