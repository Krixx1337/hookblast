import {
  applyImpulse, clamp, length, normalizeOrZero, RectCollisionWorld, scale, stepBallistic, stepCharacter,
  stepCharacterWorld, sub, TEE_PHYSICS_TUNING, type DynamicCircleCollider, type Vec2,
} from '@hookblast/physics';
import type { Input, Player, Round } from './types';

const DT = 1 / 60;
const TUNING = { ...TEE_PHYSICS_TUNING, hookLength: 540, maxFallSpeed: 1800, maxVelocity: 2400 };
const SHELL = { gravity: 700, dynamicCollisionRadius: 6 };
const BLAST_RADIUS = 130;
export const RADIUS = TUNING.bodyHalfSize.x;
export const BLAST_TICKS = 16;
export const RELOAD_TICKS = 40;
export const SHOT_SPEED = 1200;

export interface Hit {
  victim: number;
  attacker: number;
  strength: number;
}

// Heist's six-tick grace windows. Account for gravity here because the shared
// character step applies it before jumping, then let that step handle the hook.
function jump(player: Player, pressed: boolean, terrain: RectCollisionWorld): void {
  const grounded = terrain.isGrounded(player.position, TUNING.bodyHalfSize, 5);
  if (grounded) player.coyote = 6;
  if (pressed) player.jumpBuffer = 7;
  const gravity = TUNING.gravity * DT;
  if (player.jumpBuffer && player.coyote) {
    player.velocity.y = Math.min(0, player.velocity.y + gravity) - TUNING.groundJumpImpulse - gravity;
    player.coyote = 0;
    player.jumpBuffer = 0;
  } else if (pressed && player.airJumpsUsed < TUNING.allowedAirJumps) {
    player.velocity.y = Math.min(player.velocity.y - 250, -TUNING.airJumpImpulse - gravity);
    player.airJumpsUsed += 1;
    player.jumpBuffer = 0;
  } else {
    if (player.jumpBuffer) player.jumpBuffer -= 1;
    if (player.coyote && !grounded) player.coyote -= 1;
  }
}

function impulse(center: Vec2, target: Vec2, power: number, lift = 0) {
  const offset = sub(target, center);
  const distance = length(offset);
  const falloff = clamp((BLAST_RADIUS - distance) / (BLAST_RADIUS - 36), 0, 1);
  const direction = distance > 0 ? scale(offset, 1 / distance) : { x: 0, y: -1 };
  // Lift horizontal hits clear of ground friction so there's time to recover.
  direction.y -= lift * Math.abs(direction.x);
  // Use the applied magnitude directly. Recomputing a length from components
  // can break a tie between two full-power hits from different angles.
  const strength = power * falloff;
  return { delta: scale(normalizeOrZero(direction), strength), strength };
}

function explode(round: Round, center: Vec2, owner: number, combat: boolean, hits: Hit[]): void {
  round.blasts.push({ position: center, radius: BLAST_RADIUS, age: 0 });
  for (const player of round.players) {
    if (player.respawn) continue;
    const self = player.id === owner;
    if (!self && (!combat || player.shield)) continue;
    const { delta, strength } = self ? impulse(center, player.position, 640) : impulse(center, player.position, 1050, 0.4);
    applyImpulse(player, delta);
    if (!self && strength > 0) hits.push({ victim: player.id, attacker: owner, strength });
  }
  if (round.mode === 'volley' && round.ball) {
    const { velocity, position } = round.ball;
    const { delta } = impulse(center, position, 650, 0.35);
    velocity.x += delta.x;
    velocity.y += delta.y;
  }
}

export function move(round: Round, inputs: Input[]): Hit[] {
  const terrain = new RectCollisionWorld(round.platforms);
  const combat = round.mode === 'ring' || round.mode === 'playground';
  const entries = round.players.map((state, index) => {
    const input = inputs[index];
    if (state.respawn) return { state, enabled: false, input };
    if (length(input.aimDirection) > 0) state.aim = normalizeOrZero(input.aimDirection);
    if (state.cooldown > 0) state.cooldown -= 1;
    if (input.fire && !state.cooldown) {
      state.shield = 0;
      state.cooldown = RELOAD_TICKS;
      // Sweep from the center so a shot at your feet always hits the surface.
      round.grenades.push({ position: { ...state.position }, velocity: scale(state.aim, SHOT_SPEED), owner: state.id });
    }
    jump(state, input.jump && !state.previousJump, terrain);
    return { state, enabled: true, input: { ...input, jump: false, aimDirection: state.aim } };
  });
  if (combat) {
    stepCharacterWorld(entries, terrain, TUNING, DT);
  } else {
    for (const { state, input, enabled } of entries) {
      if (enabled) stepCharacter(state, input, terrain, TUNING, DT);
    }
  }

  const targets: DynamicCircleCollider[] = [];
  round.players.forEach((player, index) => {
    if (player.respawn) return;
    player.previousJump = inputs[index].jump;
    if (combat) targets.push({ id: player.id, position: player.position, radius: RADIUS });
  });
  if (round.mode === 'volley' && round.ball) targets.push({ id: -1, ...round.ball });

  round.blasts = round.blasts.filter(blast => ++blast.age < BLAST_TICKS);
  const hits: Hit[] = [];
  round.grenades = round.grenades.filter(grenade => {
    const age = (grenade.age ?? 0) + 1;
    const body = { ...grenade, age: (age - 1) * DT, lifetime: 2 };
    const result = stepBallistic(body, terrain, SHELL, DT, targets.filter(target => target.id !== grenade.owner));
    if (result.hit || result.expired) {
      explode(round, body.position, grenade.owner, combat, hits);
      return false;
    }
    grenade.age = age;
    grenade.position = body.position;
    return true;
  });
  for (const player of round.players) {
    if (!player.respawn && player.shield > 0) player.shield -= 1;
  }
  return hits;
}
