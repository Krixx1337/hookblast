import type { RunOptions } from '../heist-types';
import { createBossLevel, createRushLevel, createTrainingLevel, generateVault } from '../levels';
import { World } from '../world';
import { HeistRunner, type Run, type RunParts } from './run';

const REAL_PARTS: RunParts = {
  createWorld: (level, options) => new World(level, options),
  createVault: generateVault,
  createBoss: createBossLevel,
  createRush: createRushLevel,
  createTraining: createTrainingLevel,
};

export function createRun(options: RunOptions, parts: RunParts = REAL_PARTS): Run {
  return new HeistRunner(options, parts);
}
