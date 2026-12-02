/**
 * AMap outbound rate limiter.
 *
 * Global serial queue enforcing AMap QPS <= 2 (at least 500ms between request
 * starts). The clock and sleep function are injectable so tests can drive time
 * deterministically.
 */

export interface RateLimiterOptions {
  /** Minimum interval between two request starts, in milliseconds. Default 500. */
  minIntervalMs?: number;
  /** Clock used to measure request starts. Default `Date.now`. */
  now?: () => number;
  /** Sleep implementation used between requests. Default setTimeout Promise. */
  sleep?: (ms: number) => Promise<void>;
}

const DEFAULT_MIN_INTERVAL_MS = 500;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class RateLimiter {
  readonly minIntervalMs: number;

  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  /** Timestamp of the most recent task start; `null` before the first task. */
  private lastStartAt: number | null = null;

  /** Tail of the serial queue; never rejects so one failure cannot break the chain. */
  private tail: Promise<void> = Promise.resolve();

  constructor(options?: RateLimiterOptions) {
    const minIntervalMs = options?.minIntervalMs ?? DEFAULT_MIN_INTERVAL_MS;

    if (!(minIntervalMs >= 0)) {
      throw new RangeError("minIntervalMs must be >= 0");
    }

    this.minIntervalMs = minIntervalMs;
    this.now = options?.now ?? Date.now;
    this.sleep = options?.sleep ?? defaultSleep;
  }

  /**
   * Enqueue a task on the global serial queue.
   *
   * Tasks run FIFO and never concurrently. Two consecutive task starts are
   * separated by at least `minIntervalMs`. The first task starts immediately.
   * A rejected task rejects the returned promise only, while the queue keeps
   * running subsequent tasks.
   */
  schedule<T>(task: () => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      if (this.lastStartAt !== null) {
        const delay = this.lastStartAt + this.minIntervalMs - this.now();
        if (delay > 0) {
          await this.sleep(delay);
        }
      }

      this.lastStartAt = this.now();
      return task();
    };

    // Run only after the previous queued task settles, regardless of outcome.
    const result = this.tail.then(run, run);

    // Keep the chain alive and non-rejecting; the caller still sees `result`.
    this.tail = result.then(
      () => undefined,
      () => undefined,
    );

    return result;
  }
}

/** Global singleton shared by AMap geocoding and enrichment. */
export const amapRateLimiter: RateLimiter = new RateLimiter();
