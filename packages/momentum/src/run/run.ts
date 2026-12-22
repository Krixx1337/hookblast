import {
  DEFAULT_MODS, type Draft, type HeistEvent, type HeistRun, type HeistWorld, type LevelDefinition, type LevelResult,
  type Mods, type RelicId, type RunOptions, type RunPhase, type WorldOptions,
} from '../heist-types';
import type { KillSource, PlayerInput, WeaponId } from '../types';
import { clearGoals, gradeFor } from './grades';
import { activeHeatRules, clampHeat, heatMultiplier } from './heat';
import { drawOffers, HEART_LIMIT } from './offers';
import type { RunRelic } from './relics';
import { mixSeed } from './seeds';

export const VAULTS_PER_RUN = 6;
export const START_HEARTS = 3;
/** Loot for leaving a draft without a relic. */
export const SKIP_LOOT = 100;
/** A vault pays about 250 to 500 loot with bonuses. */
const REROLL_COST = 100;
const HEAL_COST = 200;
const HEAL_COST_PER_DEPTH = 50;
const LEVEL_STREAM = 1;
const WORLD_STREAM = 2;

/** Where levels and worlds come from. Tests pass their own. */
export interface RunParts {
  createWorld(level: LevelDefinition, options: WorldOptions): HeistWorld;
  createVault(options: { seed: number; depth: number; heat: number }): LevelDefinition;
  createBoss(options: { seed: number; heat: number }): LevelDefinition;
  createRush(options: { seed: number }): LevelDefinition;
  createTraining(): LevelDefinition;
}

/** Kills by how they were made, over the whole run. */
export type KillTally = Record<KillSource, number>;

export interface RunDraft extends Draft {
  readonly offers: readonly RunRelic[];
}

/** A run plus what the draft screen, the profile and the share card need to know. */
export interface Run extends HeistRun {
  readonly relics: readonly RunRelic[];
  readonly draft?: RunDraft;
  /** Hearts the next level starts with while drafting, live hearts otherwise. */
  readonly health: number;
  readonly maxHealth: number;
  readonly killsBySource: Readonly<KillTally>;
  /** Every relic offered so far. */
  readonly seenRelics: readonly RelicId[];
  /** Factor already included in `score`. */
  readonly scoreMultiplier: number;
}

export class HeistRunner implements Run {
  readonly levelCount: number;
  readonly scoreMultiplier: number;
  readonly killsBySource: KillTally = { slam: 0, throw: 0, terrain: 0, blast: 0, shot: 0, lightning: 0, collapse: 0 };
  phase: RunPhase = 'level';
  world: HeistWorld;
  levelIndex = 0;
  relics: readonly RunRelic[] = [];
  results: readonly LevelResult[] = [];
  seenRelics: readonly RelicId[] = [];
  wallet = 0;
  draft?: RunDraft;

  private readonly heat: number;
  private earned = 0;
  private nextHealth = START_HEARTS;
  private heartLimit = START_HEARTS;
  private weapons: readonly WeaponId[];
  /** Over the whole run, so each reroll costs more than the last. */
  private rerolls = 0;
  private draftRerolls = 0;
  private draftShown: readonly RelicId[] = [];
  private healed = false;
  private readonly thrownBodies = new Set<number>();

  constructor(readonly options: RunOptions, private readonly parts: RunParts) {
    this.heat = clampHeat(options.heat);
    this.scoreMultiplier = heatMultiplier(this.heat);
    this.levelCount = options.mode === 'heist' || options.mode === 'daily' ? VAULTS_PER_RUN + 1 : 1;
    this.weapons = [options.startWeapon];
    this.world = this.createWorld();
  }

  get score(): number {
    return Math.round(this.earned * this.scoreMultiplier);
  }

  get health(): number {
    return this.phase === 'draft' ? this.nextHealth : this.world.state.health;
  }

  get maxHealth(): number {
    return this.phase === 'draft' ? this.heartLimit : this.world.state.maxHealth;
  }

  step(input: PlayerInput): HeistEvent[] {
    if (this.phase !== 'level') return [];
    const events = this.world.step(input);
    for (const event of events) this.trackEvent(event);
    if (this.world.state.phase === 'finished') this.finishLevel();
    return events;
  }

  private trackEvent(event: HeistEvent): void {
    if (event.type === 'throw') {
      this.thrownBodies.add(event.bodyId);
    } else if (event.type === 'catch' && event.bodyId !== undefined) {
      this.thrownBodies.delete(event.bodyId);
    } else if (event.type === 'kill') {
      const wasThrown = this.thrownBodies.delete(event.bodyId);
      if (event.kind === 'crate') return;
      const source = event.source === 'terrain' && !event.weapon && wasThrown ? 'throw' : event.source;
      this.killsBySource[source] += 1;
    }
  }

  reroll(): boolean {
    if (!this.draft || this.wallet < this.draft.rerollCost) return false;
    this.wallet -= this.draft.rerollCost;
    this.rerolls += 1;
    this.draftRerolls += 1;
    this.openDraft();
    return true;
  }

  heal(): boolean {
    const cost = this.draft?.healCost;
    if (!this.draft || cost === undefined || this.wallet < cost) return false;
    this.wallet -= cost;
    this.nextHealth += 1;
    this.healed = true;
    this.draft = { ...this.draft, healCost: undefined };
    return true;
  }

  choose(relic: RelicId | undefined): void {
    if (!this.draft) return;
    if (relic === undefined) {
      this.earn(SKIP_LOOT);
    } else {
      const chosen = this.draft.offers.find(({ id }) => id === relic);
      if (!chosen) return;
      this.relics = [...this.relics, chosen];
      const hearts = chosen.hearts ?? 0;
      this.heartLimit = Math.max(1, Math.min(HEART_LIMIT, this.heartLimit + hearts));
      this.nextHealth = Math.min(this.heartLimit, this.nextHealth + Math.max(0, hearts));
    }
    this.draft = undefined;
    this.levelIndex += 1;
    this.world = this.createWorld();
    this.phase = 'level';
  }

  private createWorld(): HeistWorld {
    this.thrownBodies.clear();
    const { seed } = this.options;
    return this.parts.createWorld(this.createLevel(mixSeed(seed, LEVEL_STREAM, this.levelIndex)), {
      seed: mixSeed(seed, WORLD_STREAM, this.levelIndex),
      mods: this.buildMods(),
      weapons: this.weapons,
      health: this.nextHealth,
      maxHealth: this.heartLimit,
    });
  }

  private createLevel(seed: number): LevelDefinition {
    const { heat, parts } = this;
    if (this.options.mode === 'rush') return parts.createRush({ seed });
    if (this.options.mode === 'training') return parts.createTraining();
    if (this.levelIndex === VAULTS_PER_RUN) return parts.createBoss({ seed, heat });
    return parts.createVault({ seed, depth: this.levelIndex, heat });
  }

  private buildMods(): Mods {
    const mods = { ...DEFAULT_MODS };
    for (const rule of activeHeatRules(this.heat)) rule.apply?.(mods);
    for (const relic of this.relics) relic.apply(mods);
    return mods;
  }

  private finishLevel(): void {
    const { state, stats, level, weapons } = this.world;
    const outcome = state.outcome ?? 'died';
    const played = {
      name: level.name, kind: level.kind, outcome, seconds: state.time, parSeconds: level.parSeconds,
      loot: Math.round(state.loot), kills: stats.kills, bestChain: stats.bestChain, topSpeed: stats.topSpeed, hits: state.hits,
    };
    const goalLoot = clearGoals(played).reduce((sum, { loot }) => sum + loot, 0);
    const bonus = Math.round(goalLoot * this.buildMods().loot);
    this.results = [...this.results, { ...played, bonus, grade: gradeFor(played) }];
    this.earn(played.loot + bonus);
    this.weapons = [...weapons];
    this.nextHealth = state.health;

    if (outcome === 'died') this.phase = 'lost';
    else if (this.levelIndex === this.levelCount - 1) this.phase = 'won';
    else {
      this.phase = 'draft';
      this.draftRerolls = 0;
      this.draftShown = [];
      this.healed = false;
      this.openDraft();
    }
  }

  private openDraft(): void {
    const offers = drawOffers({
      seed: this.options.seed,
      depth: this.levelIndex,
      rerolls: this.draftRerolls,
      pool: this.options.relicPool,
      owned: this.relics.map(({ id }) => id),
      weapons: this.weapons,
      maxHearts: this.heartLimit,
      shown: this.draftShown,
    });
    const ids = offers.map(({ id }) => id);
    this.draftShown = [...this.draftShown, ...ids];
    this.seenRelics = [...new Set([...this.seenRelics, ...ids])];
    this.draft = { offers, rerollCost: REROLL_COST * (this.rerolls + 1), healCost: this.healCost() };
  }

  private healCost(): number | undefined {
    if (this.healed || this.nextHealth >= this.heartLimit) return undefined;
    const factor = activeHeatRules(this.heat).reduce((product, rule) => product * (rule.healCost ?? 1), 1);
    return (HEAL_COST + HEAL_COST_PER_DEPTH * this.levelIndex) * factor;
  }

  private earn(loot: number): void {
    this.wallet += loot;
    this.earned += loot;
  }
}
