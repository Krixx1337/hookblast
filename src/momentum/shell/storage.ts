/** Saves that can never break the game: blocked, full or corrupt storage just reads as empty. */
export class SafeStore {
  /** `open` is a function as just reading `localStorage` throws when the browser blocks it. */
  constructor(private readonly open: () => Storage) {}

  read(key: string): unknown {
    try {
      const text = this.open().getItem(key);
      return text === null ? undefined : JSON.parse(text);
    } catch {
      return undefined;
    }
  }

  /** False when nothing was saved. */
  write(key: string, value: unknown): boolean {
    try {
      this.open().setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }
}
