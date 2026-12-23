import type { Fixture } from './play';
import { turn } from './knobs';

/** Plays whatever rounds it is handed, one at a time. */
turn(JSON.parse(process.argv[2] ?? '{}'));
const { play } = await import('./play');
process.on('message', (fixture: Fixture) => { process.send!(play(fixture)); });
process.send!('ready');
