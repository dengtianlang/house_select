import { describe, expect, it } from "vitest";
import {
  coordSystemSchema,
  latSchema,
  lngSchema,
} from "@/lib/validation/common";
import { communityCreateSchema } from "@/lib/validation/community";

describe("GCJ-02 坐标边界", () => {
  it("接受北京合理经度区间并拒绝越界", () => {
    expect(lngSchema.safeParse(115.4).success).toBe(true);
    expect(lngSchema.safeParse(117.6).success).toBe(true);
    expect(lngSchema.safeParse(115.399).success).toBe(false);
    expect(lngSchema.safeParse(117.601).success).toBe(false);
    expect(lngSchema.safeParse(Number.NaN).success).toBe(false);
  });

  it("接受北京合理纬度区间并拒绝越界", () => {
    expect(latSchema.safeParse(39.4).success).toBe(true);
    expect(latSchema.safeParse(41.1).success).toBe(true);
    expect(latSchema.safeParse(39.399).success).toBe(false);
    expect(latSchema.safeParse(41.101).success).toBe(false);
  });

  it("坐标系只能标记为 gcj02", () => {
    expect(coordSystemSchema.safeParse("gcj02").success).toBe(true);
    expect(coordSystemSchema.safeParse("wgs84").success).toBe(false);
    expect(coordSystemSchema.safeParse("bd09").success).toBe(false);
  });

  it("新增小区时 lng/lat 必须成对出现", () => {
    const base = { name: "测试小区", plateId: "plate-test", avgPriceSqm: 75000 };
    expect(communityCreateSchema.safeParse(base).success).toBe(true);
    expect(
      communityCreateSchema.safeParse({ ...base, lng: 116.47 }).success,
    ).toBe(false);
    expect(
      communityCreateSchema.safeParse({ ...base, lng: 116.47, lat: 39.996 })
        .success,
    ).toBe(true);
    expect(
      communityCreateSchema.safeParse({ ...base, lng: null, lat: null })
        .success,
    ).toBe(true);
  });
});
