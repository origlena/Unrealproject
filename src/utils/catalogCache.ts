interface CacheEntry<T> {
  value: T;
  fetchedAt: number;
}

export interface SwrCacheOptions {
  ttlMs: number;
  staleMs: number;
}

export class SwrCache<T> {
  private entry: CacheEntry<T> | null = null;
  private inflight: Promise<T> | null = null;
  private readonly ttlMs: number;
  private readonly staleMs: number;

  constructor(options: SwrCacheOptions) {
    this.ttlMs = options.ttlMs;
    this.staleMs = options.staleMs;
  }

  peek(now: number = Date.now()): T | null {
    if (!this.entry) return null;
    if (now - this.entry.fetchedAt > this.staleMs) {
      this.entry = null;
      return null;
    }
    return this.entry.value;
  }

  isFresh(now: number = Date.now()): boolean {
    if (!this.entry) return false;
    return now - this.entry.fetchedAt <= this.ttlMs;
  }

  set(value: T, now: number = Date.now()): void {
    this.entry = { value, fetchedAt: now };
  }

  invalidate(): void {
    this.entry = null;
    this.inflight = null;
  }

  async getOrFetch(fetcher: () => Promise<T>, options?: { force?: boolean }): Promise<T> {
    const now = Date.now();
    const force = Boolean(options?.force);

    if (!force && this.entry && now - this.entry.fetchedAt <= this.ttlMs) {
      return this.entry.value;
    }

    if (!force && this.entry && now - this.entry.fetchedAt <= this.staleMs) {
      if (!this.inflight) {
        this.inflight = fetcher()
          .then((fresh) => {
            this.set(fresh);
            return fresh;
          })
          .catch(() => this.entry!.value)
          .finally(() => {
            this.inflight = null;
          });
      }
      return this.entry.value;
    }

    if (this.inflight) {
      return this.inflight;
    }

    this.inflight = fetcher()
      .then((fresh) => {
        this.set(fresh);
        return fresh;
      })
      .finally(() => {
        this.inflight = null;
      });

    return this.inflight;
  }
}
