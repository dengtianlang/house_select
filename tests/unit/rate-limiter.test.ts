import { describe, expect, it } from "vitest";

import { RateLimiter } from "@/server/amap/rate-limiter";

/**
 * Deterministic fake clock: `now` returns logical time advanced by `sleep`.
 * Never touches real timers, so the suite is instant and stable.
 */
const makeClock = () => {
  let current = 0;
  const sleeps: number[] = [];
  return {
    now: () => current,
    sleep: async (ms: number) => {
      sleeps.push(ms);
      current += ms;
    },
    advance: (ms: number) => {
      current += ms;
    },
    get sleeps() {
      return sleeps;
    },
  };
};

describe("RateLimiter", () => {
  it("runs the first task immediately with no sleep", async () => {
    const clock = makeClock();
    const limiter = new RateLimiter({
      minIntervalMs: 500,
      now: clock.now,
      sleep: clock.sleep,
    });

    let startedAt = -1;
    await limiter.schedule(async () => {
      startedAt = clock.now();
      return "first";
    });

    expect(startedAt).toBe(0);
    expect(clock.sleeps).toEqual([]);
  });

  it("spaces three consecutive task starts by minIntervalMs", async () => {
    const clock = makeClock();
    const limiter = new RateLimiter({
      minIntervalMs: 500,
      now: clock.now,
      sleep: clock.sleep,
    });

    const starts: number[] = [];
    const record = async () => {
      starts.push(clock.now());
    };

    await Promise.all([
      limiter.schedule(record),
      limiter.schedule(record),
      limiter.schedule(record),
    ]);

    expect(starts).toEqual([0, 500, 1000]);
    expect(clock.sleeps).toEqual([500, 500]);
  });

  it("never runs tasks concurrently (active <= 1)", async () => {
    const clock = makeClock();
    const limiter = new RateLimiter({
      minIntervalMs: 500,
      now: clock.now,
      sleep: clock.sleep,
    });

    let active = 0;
    let maxActive = 0;
    const order: number[] = [];

    const task = async (id: number) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      order.push(id);
      // Yield once so an overlap, if the limiter allowed one, would be visible.
      await Promise.resolve();
      active -= 1;
    };

    await Promise.all([
      limiter.schedule(() => task(1)),
      limiter.schedule(() => task(2)),
      limiter.schedule(() => task(3)),
    ]);

    expect(maxActive).toBe(1);
    expect(active).toBe(0);
    expect(order).toEqual([1, 2, 3]);
  });

  it("keeps QPS <= 2: ten tasks start >= 500ms apart", async () => {
    const clock = makeClock();
    const limiter = new RateLimiter({
      minIntervalMs: 500,
      now: clock.now,
      sleep: clock.sleep,
    });

    const starts: number[] = [];
    const jobs = Array.from({ length: 10 }, (_, id) =>
      limiter.schedule(async () => {
        starts.push(clock.now());
        return id;
      }),
    );

    await Promise.all(jobs);

    expect(starts).toHaveLength(10);
    for (let i = 1; i < starts.length; i += 1) {
      expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(500);
    }
    // Span excludes the first task's (absent) wait: 9 gaps * 500ms.
    const span = starts[starts.length - 1] - starts[0];
    expect(span).toBeLessThanOrEqual(5000);
  });

  it("isolates a rejection without breaking the queue", async () => {
    const clock = makeClock();
    const limiter = new RateLimiter({
      minIntervalMs: 500,
      now: clock.now,
      sleep: clock.sleep,
    });

    const starts: number[] = [];
    const first = limiter.schedule(async () => {
      starts.push(clock.now());
      throw new Error("boom");
    });
    const second = limiter.schedule(async () => {
      starts.push(clock.now());
      return 2;
    });
    const third = limiter.schedule(async () => {
      starts.push(clock.now());
      return 3;
    });

    await expect(first).rejects.toThrow("boom");

    const results = await Promise.allSettled([first, second, third]);

    expect(results.map((r) => r.status)).toEqual([
      "rejected",
      "fulfilled",
      "fulfilled",
    ]);
    expect(starts).toEqual([0, 500, 1000]);
    expect(clock.sleeps).toEqual([500, 500]);
  });

  it("executes tasks in submission order", async () => {
    const clock = makeClock();
    const limiter = new RateLimiter({
      minIntervalMs: 500,
      now: clock.now,
      sleep: clock.sleep,
    });

    const executed: string[] = [];
    const submitted = ["a", "b", "c", "d"].map((id) =>
      limiter.schedule(async () => {
        executed.push(id);
        return id;
      }),
    );

    await Promise.all(submitted);
    expect(executed).toEqual(["a", "b", "c", "d"]);
  });

  it("does not sleep when minIntervalMs is 0", async () => {
    const clock = makeClock();
    const limiter = new RateLimiter({
      minIntervalMs: 0,
      now: clock.now,
      sleep: clock.sleep,
    });

    const starts: number[] = [];
    await Promise.all([
      limiter.schedule(async () => {
        starts.push(clock.now());
      }),
      limiter.schedule(async () => {
        starts.push(clock.now());
      }),
      limiter.schedule(async () => {
        starts.push(clock.now());
      }),
    ]);

    expect(clock.sleeps).toEqual([]);
    expect(starts).toEqual([0, 0, 0]);
  });

  it("passes through the task return value", async () => {
    const clock = makeClock();
    const limiter = new RateLimiter({
      minIntervalMs: 500,
      now: clock.now,
      sleep: clock.sleep,
    });

    await expect(limiter.schedule(async () => 42)).resolves.toBe(42);
  });
});
