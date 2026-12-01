import { describe, expect, it } from "vitest";
import { evaluateHardFilters } from "@/lib/scoring/hard-filters";
import { makeCommunity } from "../fixtures/communities";
import { makeContext } from "../fixtures/context";
import { makePlateWithoutSchoolCard } from "../fixtures/plates";
import { makeProfile } from "../fixtures/profile";

describe("硬门槛：预算 / 行政区 / 学区 / 标签 / 房龄", () => {
  it("预算购买力：65㎡ × 11 万 = 715 万 > 600 万 × 1.1 = 660 万", () => {
    const profile = makeProfile({
      budgetMaxWan: 600,
      targetAreaSqm: 65,
      workplaces: [],
    });
    const result = evaluateHardFilters(
      makeContext({
        profile,
        community: makeCommunity({ avgPriceSqm: 110000 }),
      }),
    );

    expect(result.passed).toBe(false);
    expect(result.checks.budget.status).toBe("fail");
    expect(result.rejectionReasons).toHaveLength(1);
    expect(result.rejectionReasons[0]).toContain("715");
    expect(result.rejectionReasons[0]).toContain("660");
  });

  it("预算恰好等于缓冲上限时通过（严格 <=）", () => {
    const profile = makeProfile({
      budgetMaxWan: 600,
      targetAreaSqm: 60,
      workplaces: [],
    });
    const result = evaluateHardFilters(
      makeContext({
        profile,
        community: makeCommunity({ avgPriceSqm: 110000 }),
      }),
    );
    expect(result.passed).toBe(true);
    expect(result.checks.budget.status).toBe("pass");
  });

  it("行政区白名单", () => {
    const allowed = evaluateHardFilters(
      makeContext({
        profile: makeProfile({
          workplaces: [],
          hardFilters: { allowedDistricts: ["district-chaoyang"] },
        }),
      }),
    );
    expect(allowed.passed).toBe(true);

    const rejected = evaluateHardFilters(
      makeContext({
        profile: makeProfile({
          workplaces: [],
          hardFilters: { allowedDistricts: ["district-dongcheng"] },
        }),
        districtName: "朝阳",
      }),
    );
    expect(rejected.passed).toBe(false);
    expect(rejected.rejectionReasons[0]).toContain("朝阳");
  });

  it("学区风险标签：命中淘汰，卡片缺失则跳过", () => {
    const rejected = evaluateHardFilters(
      makeContext({
        profile: makeProfile({
          workplaces: [],
          hardFilters: { excludedSchoolRiskTags: ["高滑档风险"] },
        }),
        community: makeCommunity({
          schoolCard: { riskTags: ["高滑档风险"] },
        }),
      }),
    );
    expect(rejected.passed).toBe(false);
    expect(rejected.rejectionReasons[0]).toContain("高滑档风险");

    const skipped = evaluateHardFilters(
      makeContext({
        profile: makeProfile({
          workplaces: [],
          hardFilters: { excludedSchoolRiskTags: ["高滑档风险"] },
        }),
        plate: makePlateWithoutSchoolCard(),
        community: makeCommunity({ schoolCard: null }),
      }),
    );
    expect(skipped.passed).toBe(true);
    expect(skipped.checks.schoolRisk.status).toBe("skipped");
    expect(skipped.skippedChecks.some((item) => item.includes("学区"))).toBe(
      true,
    );
  });

  it("居住硬伤标签：命中淘汰，null 跳过，[] 通过", () => {
    const rejected = evaluateHardFilters(
      makeContext({
        profile: makeProfile({
          workplaces: [],
          hardFilters: { excludedTags: ["无电梯"] },
        }),
        community: makeCommunity({ pitfallTags: ["无电梯", "临高架"] }),
      }),
    );
    expect(rejected.passed).toBe(false);
    expect(rejected.rejectionReasons[0]).toContain("无电梯");

    const skipped = evaluateHardFilters(
      makeContext({
        profile: makeProfile({
          workplaces: [],
          hardFilters: { excludedTags: ["无电梯"] },
        }),
        community: makeCommunity({ pitfallTags: null }),
      }),
    );
    expect(skipped.passed).toBe(true);
    expect(skipped.checks.tags.status).toBe("skipped");

    const clean = evaluateHardFilters(
      makeContext({
        profile: makeProfile({
          workplaces: [],
          hardFilters: { excludedTags: ["无电梯"] },
        }),
        community: makeCommunity({ pitfallTags: [] }),
      }),
    );
    expect(clean.passed).toBe(true);
    expect(clean.checks.tags.status).toBe("pass");
  });

  it("房龄硬下限：低于下限淘汰，缺失跳过", () => {
    const rejected = evaluateHardFilters(
      makeContext({
        profile: makeProfile({
          workplaces: [],
          hardFilters: { minBuiltYear: 2000 },
        }),
        community: makeCommunity({ builtYear: 1998 }),
      }),
    );
    expect(rejected.passed).toBe(false);
    expect(rejected.rejectionReasons[0]).toContain("1998");

    const skipped = evaluateHardFilters(
      makeContext({
        profile: makeProfile({
          workplaces: [],
          hardFilters: { minBuiltYear: 2000 },
        }),
        community: makeCommunity({ builtYear: null }),
      }),
    );
    expect(skipped.passed).toBe(true);
    expect(skipped.checks.builtYear.status).toBe("skipped");
  });

  it("未配置的可选门槛全部 skipped，不误杀", () => {
    const result = evaluateHardFilters(
      makeContext({ profile: makeProfile({ workplaces: [] }) }),
    );
    expect(result.passed).toBe(true);
    expect(result.skippedChecks.length).toBeGreaterThan(0);
    expect(result.checks.schoolRisk.status).toBe("skipped");
    expect(result.checks.tags.status).toBe("skipped");
    expect(result.checks.builtYear.status).toBe("skipped");
    expect(result.checks.commute.status).toBe("skipped");
  });
});
