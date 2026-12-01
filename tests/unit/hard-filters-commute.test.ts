import { describe, expect, it } from "vitest";
import { evaluateHardFilters } from "@/lib/scoring/hard-filters";
import { makeContext } from "../fixtures/context";
import { makeEmptyGeo, makeGeo } from "../fixtures/geo";
import { makeProfile, WORKPLACES } from "../fixtures/profile";

function commuteGeo(wangjing: number | null, guomao: number | null) {
  const workplaces = [];
  if (wangjing !== null) {
    workplaces.push({ workplaceId: "wp-wangjing", minutes: wangjing });
  }
  if (guomao !== null) {
    workplaces.push({ workplaceId: "wp-guomao", minutes: guomao });
  }
  return makeGeo({ commuteResult: { workplaces } });
}

describe("硬门槛：最大单程通勤", () => {
  it("双人短板 68 > 55 淘汰并指出工作地与耗时", () => {
    const profile = makeProfile({
      hardFilters: { maxCommuteMinutes: 55 },
    });
    const result = evaluateHardFilters(
      makeContext({ profile, geo: commuteGeo(35, 68) }),
    );

    expect(result.passed).toBe(false);
    expect(result.checks.commute.status).toBe("fail");
    expect(result.rejectionReasons).toHaveLength(1);
    expect(result.rejectionReasons[0]).toContain("国贸");
    expect(result.rejectionReasons[0]).toContain("68");
    expect(result.rejectionReasons[0]).toContain("55");
  });

  it("低权重工作地超时仍然淘汰（硬门槛看最大单程）", () => {
    const profile = makeProfile({
      hardFilters: { maxCommuteMinutes: 55 },
      workplaces: [
        { ...WORKPLACES[0], weight: 0.9 },
        { ...WORKPLACES[1], weight: 0.1 },
      ],
    });
    const result = evaluateHardFilters(
      makeContext({ profile, geo: commuteGeo(35, 68) }),
    );
    expect(result.passed).toBe(false);
  });

  it("恰好等于上限时通过", () => {
    const profile = makeProfile({
      hardFilters: { maxCommuteMinutes: 55 },
    });
    const result = evaluateHardFilters(
      makeContext({ profile, geo: commuteGeo(35, 55) }),
    );
    expect(result.passed).toBe(true);
    expect(result.checks.commute.status).toBe("pass");
  });

  it("无工作地 / 无阈值 / 无缓存均跳过而非淘汰", () => {
    const noWorkplace = evaluateHardFilters(
      makeContext({
        profile: makeProfile({
          workplaces: [],
          hardFilters: { maxCommuteMinutes: 55 },
        }),
      }),
    );
    expect(noWorkplace.passed).toBe(true);
    expect(noWorkplace.checks.commute.status).toBe("skipped");

    const noThreshold = evaluateHardFilters(
      makeContext({
        profile: makeProfile({
          hardFilters: { maxCommuteMinutes: null },
        }),
      }),
    );
    expect(noThreshold.passed).toBe(true);
    expect(noThreshold.checks.commute.status).toBe("skipped");

    const noCache = evaluateHardFilters(
      makeContext({
        profile: makeProfile({
          hardFilters: { maxCommuteMinutes: 55 },
        }),
        geo: makeEmptyGeo(),
      }),
    );
    expect(noCache.passed).toBe(true);
    expect(noCache.checks.commute.status).toBe("skipped");
  });

  it("仅有一个工作地缓存时按可用数据判断并提示缺失", () => {
    const profile = makeProfile({
      hardFilters: { maxCommuteMinutes: 55 },
    });
    const result = evaluateHardFilters(
      makeContext({ profile, geo: commuteGeo(35, null) }),
    );
    expect(result.passed).toBe(true);
    expect(result.checks.commute.status).toBe("pass");
    expect(result.checks.commute.detail).toContain("国贸");
  });
});
