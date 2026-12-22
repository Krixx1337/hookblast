import { clamp, distance, normalizeOrZero, sub, vec, type Vec2 } from '@hookblast/physics';
import { floorY, stage } from './maps';
import { RADIUS, SHOT_SPEED } from './motion';
import type { Input, Player, Round } from './types';

function steer(dx: number, aim: Vec2, jump = false, hook = false, fire = false): Input {
  return {
    direction: Math.abs(dx) < 12 ? 0 : Math.sign(dx),
    aimDirection: normalizeOrZero(aim), jump, hook, fire,
  };
}

function race(round: Round, player: Player): Input {
  const { position: { x, y }, id, score, velocity } = player;
  const next = score % round.gates.length;
  const gate = round.gates[next];
  const dx = gate.x - x;
  const delay = 68 + ((round.seed ?? 0) + id * 11) % 31;
  if (round.tick - (player.reaction ?? 0) < delay) return steer(0, sub(gate, player.position));
  if (next === 1) {
    // Take the step up or grapple the center shelf from its right edge.
    const jump = y > 365 && (player.grounded || (id !== 2 && velocity.y > -120)) && !player.previousJump;
    const hook = id !== 2 && x > 765 && x < 1030 && y > 330;
    const approach = y > 473 ? 1060 - x : x < 760 && y > 365 ? 835 - x : dx;
    return steer(approach, sub(vec(710, 345), player.position), jump, hook);
  }
  const dash = next === 0 && id === 3 && score > 0 && x < 320 && player.grounded;
  return steer(dx, dash ? vec(-1, 0.6) : vec(dx, 0), !dash && x < 310 && player.grounded && next === 0, false, dash);
}

function volley(round: Round, player: Player): Input {
  const ball = round.ball!;
  const { position, velocity, id } = player;
  const side = id < 2 ? 1 : -1;
  const aim = sub(ball.position, position);
  const time = Math.max(0, timeToFall(ball.velocity.y, floorY - 65 - ball.position.y));
  const x = clamp(ball.position.x + ball.velocity.x * time, 30, 1250);
  const mate = round.players[id ^ 1];
  const reach = x - mate.position.x;
  const floorTime = timeToFall(ball.velocity.y, floorY - ball.radius - ball.position.y);
  const landing = vec(ball.position.x + ball.velocity.x * floorTime, floorY - ball.radius);
  const passiveBump = distance(mate.position, landing) < RADIUS + ball.radius;
  const committed = passiveBump || mate.velocity.x * reach > 0 || mate.velocity.y < 0;
  const reachable = Math.abs(reach) < time * 470 + 42 && mate.position.y > ball.position.y - 30;
  const cover = id === 1 ? committed && reachable : (x < 960) !== (id === 2);
  const home = id === 2 ? 825 : id === 3 ? 1100 : 185;
  if ((640 - x) * side < 0 || cover) return steer(home - position.x, aim);

  const target = x - side * (8 + ((round.seed ?? 0) + id * 13) % 18);
  const jump = time < 0.38 && time > 0.16 && Math.abs(aim.x) < 110 && player.grounded;
  const fire = aim.y < -40 && aim.y > -165 && aim.x * side > 0 && Math.abs(aim.x) < 130;
  return steer(target - position.x - velocity.x * 0.04, aim, jump, false, fire);
}

function timeToFall(vy: number, drop: number): number {
  return (Math.sqrt(Math.max(0, vy * vy + 1600 * drop)) - vy) / 800;
}

function ring(round: Round, player: Player): Input {
  const { position: { x, y }, velocity, id } = player;
  const dx = 640 - x;
  const seed = round.seed ?? 0;
  // Release the underside before trying to climb around the nearest edge.
  if (y >= stage.y + stage.height && Math.abs(dx) <= stage.width / 2 + RADIUS) {
    const out = dx > 0 ? -1 : 1;
    return steer(out * 100, vec(out, -1));
  }
  const staggered = round.hits.some(hit => hit.victim === id && round.tick - hit.tick < 12 + (seed + id * 7) % 12);
  if (staggered && !player.grounded) return steer(velocity.x, vec(dx, 0));
  if (Math.abs(dx) > 380 || y > 530) {
    const anchor = y > 445 && Math.abs(dx) > 320 ? vec(dx > 0 ? 340 : 940, 520) : vec(dx > 0 ? 300 : 980, 255);
    const jump = velocity.y > 100 && !player.previousJump && (round.tick + id) % 7 === 0;
    return steer(dx, sub(anchor, player.position), jump, player.hook.phase !== 'retracting');
  }

  const opponents = round.players.filter(p => p !== player && !p.respawn && !p.shield);
  const range = (p: Player) => distance(p.position, player.position);
  const target = opponents.sort((a, b) => range(a) - range(b))[0];
  if (!target) return steer(dx, vec(dx, 0));
  const aim = sub(target.position, player.position);
  const lead = range(target) / SHOT_SPEED;
  aim.x += target.velocity.x * lead * 0.65;
  aim.y += 10 + target.velocity.y * lead * 0.6 - 350 * lead * lead;
  const flank = 640 + 230 * Math.sin(seed + round.tick / 95 + id * 2);
  const move = Math.abs(aim.x) > 300 ? aim.x : flank - x;
  const jump = player.grounded && (round.tick + id * 31) % 147 === 0;
  const fire = round.tick > id * 14 && range(target) < 530 && (round.tick + id + seed) % 9 === 0;
  return steer(move, aim, jump, false, fire);
}

export function botInput(round: Round, player: Player): Input {
  switch (round.mode) {
    case 'race': return race(round, player);
    case 'volley': return volley(round, player);
    case 'ring': return ring(round, player);
    case 'playground': {
      const target = round.tick % 280 < 140 ? 780 : 955;
      return steer(target - player.position.x, sub(round.players[0].position, player.position));
    }
  }
}
