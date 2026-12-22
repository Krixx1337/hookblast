import type { BodyKind } from '../types';
import { bruiser } from './bruiser';
import { crate } from './crate';
import { drone } from './drone';
import { hunter } from './hunter';
import { popper } from './popper';
import { turret } from './turret';
import type { EnemyDefinition } from './types';
import { warden } from './warden';

/** Typed by kind, so a new BodyKind doesn't compile until its definition is listed here. */
export const ENEMIES: Readonly<Record<BodyKind, EnemyDefinition>> = {
  drone, bruiser, crate, popper, turret, hunter, warden,
};
