import { ARENAS } from '.';
import { playEverywhere } from './everywhere';

// The slowest event, so every other map is in a file of its own.
playEverywhere(['football'], ARENAS.filter((_, i) => i % 2 === 0));
