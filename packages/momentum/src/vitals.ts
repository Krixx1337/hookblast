import type { SimBody } from './bodies';
import type { HurtCause, Outcome } from './heist-types';
import { DT, TUNING } from './tuning';
import type { Vec2 } from './types';
import type { World } from './world';

/** Hearts: losing, gaining and running out of them. */
export class Vitals {
  private secondWinds: number;

  constructor(private readonly world: World) {
    this.secondWinds = world.mods.secondWinds;
  }

  step(): void {
    const { state } = this.world;
    state.invulnerable = Math.max(0, state.invulnerable - DT);
  }

  /** Nothing can hurt the player: not started, just hurt, or already done. */
  get safe(): boolean {
    const { state, control, player } = this.world;
    return control.protected || state.invulnerable > 0 || state.phase === 'finished' || !player.alive;
  }

  /** Costs a heart and throws the player at `knock`. False if they can't be hurt right now. */
  hurt(cause: HurtCause, knock?: Vec2, by?: SimBody): boolean {
    if (this.safe) return false;
    const { world } = this;
    const { state, player } = world;
    state.health = Math.max(world.level.kind === 'training' ? 1 : 0, state.health - 1);
    state.hits += 1;
    state.invulnerable = TUNING.vitals.invulnerable;
    world.emit({ type: 'hurt', position: { ...player.position }, cause, health: state.health });
    if (by) world.emit({ type: 'player-hit', position: { ...player.position }, bodyId: by.id });
    if (knock) {
      player.velocity = { ...knock };
      world.control.airJumpLift = 0;
      world.hook.shakeOff();
    }
    world.control.breakChain();
    if (state.health > 0) return true;
    if (this.secondWinds > 0) {
      this.secondWinds -= 1;
      state.health = 1;
      state.invulnerable = TUNING.vitals.secondWindInvulnerable;
      world.arsenal.reloadAll();
      world.emit({ type: 'relic', effect: 'second-wind', position: { ...player.position } });
    } else this.finish('died');
    return true;
  }

  heal(amount: number): boolean {
    const { state, player } = this.world;
    if (state.health >= state.maxHealth || state.phase === 'finished') return false;
    state.health = Math.min(state.maxHealth, state.health + amount);
    this.world.emit({ type: 'heal', position: { ...player.position }, health: state.health });
    return true;
  }

  finish(outcome: Outcome): void {
    const { world } = this;
    const { state, player } = world;
    if (state.phase === 'finished') return;
    world.enterPhase('finished');
    state.outcome = outcome;
    world.hook.drop();
    player.alive = outcome !== 'died';
    player.velocity = { x: 0, y: 0 };
    player.slamming = false;
    world.emit({ type: 'finished', position: { ...player.position }, outcome });
  }
}
