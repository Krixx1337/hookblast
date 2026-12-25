import { applyImpulse, clamp, clampLength, length, normalizeOrZero, scale, sub } from '@hookblast/physics';
import { blastFalloff, influence } from './combat';
import { stagger } from './motion';
import { physicsAt } from './physics';
import { isGone } from './queries';
import { mates } from './rules';
import { addShot, alive, emit, type State } from './state';
import { DT } from './tuning';
import type { Input, Shot } from './types';

const DUCK = { speed: 330, acceleration: 900 };

/** Knocked-out players paddle along the water and lob balloons at whoever is left. */
export function stepDucks(round: State, inputs: readonly Input[]): void {
  for (const player of round.players) {
    if (!player.out || round.water === undefined) continue;
    const { move, fire } = inputs[player.seat];
    const change = clamp(move, -1, 1) * DUCK.speed - player.velocity.x;
    player.velocity = { x: player.velocity.x + clamp(change, -DUCK.acceleration * DT, DUCK.acceleration * DT), y: 0 };
    // Those who fell in off the side can paddle back in, not further out.
    const x = clamp(player.position.x + player.velocity.x * DT, Math.min(40, player.position.x), Math.max(round.size.width - 40, player.position.x));
    if (x !== player.position.x + player.velocity.x * DT) player.velocity.x = 0;
    player.position = { x, y: Math.max(30, round.water) };
    player.hook.position = { ...player.position };
    if (!fire || player.cooldown || !isGone(player)) continue;
    const { reload, speed } = physicsAt(round, player.position).balloon;
    player.cooldown = player.reload = reload;
    // Always thrown upwards: the water is right below.
    const aim = normalizeOrZero({ x: player.aim.x, y: Math.min(player.aim.y, -0.25) });
    addShot(round, 'balloon', player.seat, { x, y: player.position.y - 24 }, scale(aim, speed));
  }
}

/** A shove without wobble or broken floor, so ducks can meddle but not decide a round alone. */
export function popBalloon(round: State, { owner, position }: Shot): void {
  const { blast: radius, core, push } = physicsAt(round, position).balloon;
  emit(round, { type: 'blast', position: { ...position }, radius, weapon: 'balloon', owner });
  for (const player of alive(round)) {
    if (mates(round, owner, player.seat)) continue;
    const offset = sub(player.position, position);
    const power = push * blastFalloff(length(offset), { radius, core });
    if (!power) continue;
    const direction = normalizeOrZero(offset);
    applyImpulse(player, clampLength({ x: direction.x * power, y: Math.min(direction.y, -0.3) * power }, power));
    player.hitAt = round.tick;
    player.footing = 0;
    stagger(player, power + 100);
    influence(round, player, owner, 'blast', power);
    emit(round, { type: 'hit', seat: player.seat, by: owner, power, wobble: player.wobble, weapon: 'balloon' });
  }
}
