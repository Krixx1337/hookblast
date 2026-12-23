import { clamp, distance, length, normalizeOrZero, scale, sub, type Vec2 } from '@hookblast/physics';
import { blastFalloff } from '../sim/combat';
import { bouncePlayers } from '../sim/hazards/bumpers';
import { movePlayers } from '../sim/motion';
import { floorUnder } from '../sim/queries';
import { flyShot } from '../sim/shots';
import type { Body, State } from '../sim/state';
import { shareTerrain } from '../sim/terrain';
import { BODY_RADIUS, DT, GRENADE, HAMMER, SCATTER, SELF_BLAST, TUNING, VORTEX } from '../sim/tuning';
import { type Block, type Input, type Player, type Round, type Seat, type Shot } from '../sim/types';
import { vortexPull } from '../sim/weapons/vortex';
import { futureOf } from './future';
import { pointing, turnTo, type Hand } from './hand';

/** Something to do with the whole body: a jump, a swing, a blast jump, or a mix. */
export interface Move {
  /** Steer to this x. */
  to: number;
  /** Speed of the floor it is heading for. */
  drift?: number;
  /** Ticks to wait before steering, to clear a ledge first. */
  wait?: number;
  /** Ticks to press jump on. */
  jumps: readonly number[];
  /** Hook a spot. On a moving block, `from` is where that was at the time. Below `over` it stays with the rope, not to end up under a floor. */
  hook?: { spot: Vec2; block?: number; from?: Vec2; hang?: boolean; over?: number };
  /** Fire this way once the ground or water is this near below. Infinity means right away. */
  blast?: { aim: Vec2; below: number };
}

/** A move being carried out. */
export interface Run extends Hand {
  move: Move;
  /** Ticks since it began. */
  age: number;
  rope: 'ready' | 'out' | 'done';
  fired: boolean;
}

export const begin = (move: Move, { angle }: Hand): Run => ({ move, angle, age: 0, rope: move.hook ? 'ready' : 'done', fired: !move.blast });

/** Hands and feet for a target x, letting go early enough not to slide past it. */
export function steer({ position, velocity, grounded }: Player, to: number): number {
  const left = to - position.x - velocity.x * (grounded ? 0.03 : 0.2);
  return Math.abs(left) < 9 ? 0 : clamp(left / 30, -1, 1);
}

/** What to press this tick to carry on with a move. The same code plays it for real and in rehearsal. */
export function perform(round: Round, body: Player, run: Run, turn: number): Input {
  const { move } = run;
  const age = run.age++;
  const to = move.to + (move.drift ?? 0) * age * DT;
  const input: Input = {
    move: age < (move.wait ?? 0) ? 0 : steer(body, to), jump: move.jumps.includes(age), hook: false, fire: false, aim: body.aim,
  };
  const { position } = body;
  if (run.rope !== 'done' && position.y + BODY_RADIUS > (move.hook?.over ?? Infinity)) input.move = steer(body, move.hook!.spot.x);
  if (!run.fired && move.blast) {
    const off = turnTo(run, move.blast.aim, turn);
    const depth = Math.min(floorUnder(round, position)?.y ?? Infinity, round.water ?? Infinity) - position.y;
    if (off < 0.12 && !body.cooldown && (depth < move.blast.below || move.blast.below === Infinity)) {
      input.fire = true;
      run.fired = true;
    }
  }
  if (run.rope !== 'done' && move.hook && (run.fired || run.rope === 'out')) {
    const { block: id, spot, from, hang } = move.hook;
    if (run.rope === 'ready') {
      const carrier = from && round.blocks.find(block => block.id === id);
      const now = carrier ? { x: spot.x + carrier.x - from.x, y: spot.y + carrier.y - from.y } : spot;
      const off = turnTo(run, sub(now, position), turn);
      if (off < 0.02 && body.hook.phase === 'idle' && !body.previousHook) {
        input.hook = true;
        run.rope = 'out';
      }
    } else {
      const { phase } = body.hook;
      const home = !hang && phase === 'attached' && Math.abs(position.x - to) < 120 && floorUnder(round, position);
      if (phase === 'retracting' || phase === 'idle' || home) run.rope = 'done';
      else input.hook = true;
    }
  }
  input.aim = pointing(run);
  return input;
}

export interface Outcome {
  end: 'landed' | 'hanging' | 'lost' | 'flying';
  position: Vec2;
  ticks: number;
}

/**
 * Play the rest of a move out in the mind: the real movement on a copy of the body, with everybody else standing
 * still. What a practised player feels without thinking. With a `spy` it sees every position, and goes on past the landing.
 */
export function rehearse(round: Round, seat: Seat, begun: Run, turn: number, horizon = 75, spy?: (position: Vec2, ticks: number) => void): Outcome {
  const real = round.players[seat] as Body;
  const body: Body = {
    ...real, position: { ...real.position }, velocity: { ...real.velocity },
    hook: { ...real.hook, position: { ...real.hook.position }, direction: { ...real.hook.direction } },
    holding: undefined, heldBy: undefined, influences: [],
  };
  const view = round as State;
  const stage: State = { ...view, players: [body], events: [], pendulums: [], geysers: [], shots: [] };
  const run = { ...begun };
  const vortexes = round.vortexes.map(({ position, until }) => ({ position, until }));
  const lastJump = (run.move.jumps.at(-1) ?? -1) - run.age;
  const inputs: Input[] = [];
  let shot: Shot | undefined;
  for (let ticks = 1; ticks <= horizon; ticks++) {
    stage.tick++;
    const future = futureOf(view, ticks);
    if (stage.blocks !== future.blocks) {
      ride(body, stage.blocks, future.blocks);
      stage.blocks = future.blocks;
    }
    shareTerrain(future, stage);
    const input = inputs[seat] = perform(stage, body, run, turn);
    body.aim = input.aim;
    if (body.cooldown) body.cooldown--;
    if (input.fire) {
      if (body.weapon === 'scatter') {
        if (body.aim.y > 0.3) body.velocity.y = Math.min(body.velocity.y, 0);
        push(body, scale(body.aim, -SCATTER.recoil));
      } else if (body.weapon === 'hammer') {
        if (body.aim.y < 0.25 && body.velocity.y > 0) body.velocity.y *= 0.45;
        push(body, scale(body.aim, HAMMER.lunge));
      } else if (body.weapon !== 'laser') {
        const speed = body.weapon === 'vortex' ? VORTEX.speed : GRENADE.speed;
        shot = { id: -1, kind: body.weapon, owner: seat, position: { ...body.position }, velocity: scale(body.aim, speed), age: 0 };
      }
    }
    const before = { ...body.velocity };
    movePlayers(stage, inputs);
    bouncePlayers(stage, { [seat]: before } as unknown as Vec2[]);
    for (const vortex of vortexes) if (vortex.until > stage.tick) push(body, vortexPull(vortex.position, body.position));
    if (shot && flyShot(stage, shot, [])) {
      if (shot.kind === 'vortex') vortexes.push({ position: shot.position, until: stage.tick + VORTEX.openTicks });
      else {
        const offset = sub(body.position, shot.position);
        push(body, scale(length(offset) ? normalizeOrZero(offset) : { x: 0, y: -1 }, SELF_BLAST * blastFalloff(length(offset))));
      }
      shot = undefined;
    }
    if (body.position.y + BODY_RADIUS > (round.water ?? Infinity)) return { end: 'lost', position: body.position, ticks };
    spy?.(body.position, ticks);
    if (!spy && body.grounded && ticks > lastJump + 1 && run.rope !== 'out' && run.fired) return { end: 'landed', position: body.position, ticks };
  }
  const hanging = body.hook.phase === 'attached' && distance(body.hook.position, body.position) < TUNING.hookDragMinDistance + 40;
  return { end: hanging ? 'hanging' : 'flying', position: body.position, ticks: horizon };
}

/** Keep a hook stuck to the block it bit while that moves. */
function ride({ hookedTo, hook }: Body, before: readonly Block[], after: readonly Block[]): void {
  if (hookedTo === undefined) return;
  const old = before.find(({ id }) => id === hookedTo);
  const now = after.find(({ id }) => id === hookedTo);
  if (!old || !now) return;
  hook.position.x += now.x - old.x;
  hook.position.y += now.y - old.y;
}

function push({ velocity }: Body, { x, y }: Vec2): void {
  velocity.x += x;
  velocity.y += y;
}
