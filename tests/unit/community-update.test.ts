import { describe, expect, it } from "vitest";
import {
  communityCreateSchema,
  communityUpdateSchema,
} from "@/lib/validation/community";

describe("小区录入与更新校验", () => {
  it("极简新增只要求 name / plateId / avgPriceSqm", () => {
    expect(
      communityCreateSchema.safeParse({
        name: "融科橄榄城",
        plateId: "plate-wangjing",
        avgPriceSqm: 95000,
      }).success,
    ).toBe(true);

    expect(
      communityCreateSchema.safeParse({
        name: " ",
        plateId: "plate-wangjing",
        avgPriceSqm: 95000,
      }).success,
    ).toBe(false);
    expect(
      communityCreateSchema.safeParse({
        name: "测试",
        plateId: "plate-wangjing",
        avgPriceSqm: -1,
      }).success,
    ).toBe(false);
  });

  it("主观星级必须带 rationale 依据", () => {
    expect(
      communityUpdateSchema.safeParse({
        qualityScores: { communityStars: 4 },
      }).success,
    ).toBe(false);
    expect(
      communityUpdateSchema.safeParse({
        qualityScores: {
          communityStars: 4,
          communityRationale: "物业维护较好",
        },
      }).success,
    ).toBe(true);
    expect(
      communityUpdateSchema.safeParse({
        qualityScores: { communityStars: 6, communityRationale: "越界" },
      }).success,
    ).toBe(false);
  });

  it("学区卡片星级限制 1–5", () => {
    expect(
      communityUpdateSchema.safeParse({
        schoolCard: { comboRating: 0, riskTags: ["稳健多校派位"] },
      }).success,
    ).toBe(false);
    expect(
      communityUpdateSchema.safeParse({
        schoolCard: { comboRating: 4, riskTags: ["稳健多校派位"] },
      }).success,
    ).toBe(true);
  });

  it("避坑标签支持 null / [] / 数组三态", () => {
    expect(
      communityUpdateSchema.safeParse({ pitfallTags: null }).success,
    ).toBe(true);
    expect(
      communityUpdateSchema.safeParse({ pitfallTags: [] }).success,
    ).toBe(true);
    expect(
      communityUpdateSchema.safeParse({ pitfallTags: ["无电梯"] }).success,
    ).toBe(true);
  });

  it("坐标越界被拒绝", () => {
    expect(
      communityUpdateSchema.safeParse({
        lng: 120,
        lat: 39.9,
      }).success,
    ).toBe(false);
  });
});
