import { fork } from 'node:child_process';
import { availableParallelism, constants, setPriority } from 'node:os';
import { fileURLToPath } from 'node:url';
import type { Settings } from './knobs';
import type { Fixture, Played } from './play';

/** Leaves most of the machine to whoever is using it. BOTS_CORES says otherwise. */
export const CORES = Number(process.env.BOTS_CORES) || Math.max(1, Math.min(6, Math.floor(availableParallelism() * 0.4)));

/** Plays rounds side by side, each next one going to whoever is free. The results come in the order asked for. */
export async function playAll(fixtures: readonly Fixture[], settings: Settings = {}, cores = CORES): Promise<Played[]> {
  const results: Played[] = [];
  let next = 0;
  // Not as JSON: that would lose `crates: undefined`, and the crates would be back.
  const work = () => new Promise<void>((done, fail) => {
    const child = fork(fileURLToPath(new URL('./worker.ts', import.meta.url)), [JSON.stringify(settings)], { execArgv: ['--import', 'tsx'], stdio: ['ignore', 'inherit', 'pipe', 'ipc'], serialization: 'advanced' });
    try { setPriority(child.pid!, constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* It only runs less politely. */ }
    let busy: number | undefined;
    let trouble = '';
    child.stderr!.on('data', data => { trouble += data; });
    child.on('message', (message: Played | 'ready') => {
      if (message !== 'ready') results[busy!] = message;
      if (next >= fixtures.length) { child.disconnect(); return; }
      busy = next++;
      child.send(fixtures[busy]);
    });
    child.on('error', fail);
    child.on('exit', code => (code ? fail(new Error(trouble.match(/Error: .*/)?.[0] ?? trouble)) : done()));
  });
  await Promise.all(Array.from({ length: Math.min(cores, fixtures.length) }, work));
  return results;
}
