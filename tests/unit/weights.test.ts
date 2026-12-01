import { describe, expect, it } from "vitest";
import { PRESET_WEIGHTS } from "@/lib/scoring/constants";
import { normalizeWeights, resolveWeights } from "@/lib/scoring/weights";
import { makeProfile } from "../fixtures/profile";

describe("权重模板与归一化", () => {
  it("4 套预设权重与产品设计一致", () => {
    expect(PRESET_WEIGHTS.commuter.weights).toEqual({
      potential: 20,
      school: 10,
      quality: 15,
      amenities: 35,
      finance: 20,
    });
    expect(PRESET_WEIGHTS.school.weights).toEqual({
      potential: 15,
      school: 35,
      quality: 20,
      amenities: 20,
      finance: 10,
    });
    expect(PRESET_WEIGHTS.improvement.weights).toEqual({
      potential: 20,
      school: 15,
      quality: 35,
      amenities: 20,
      finance: 10,
    });
    expect(PRESET_WEIGHTS.asset.weights).toEqual({
      potential: 30,
      school: 20,
      quality: 20,
      amenities: 15,
      finance: 15,
    });
  });

  it("自定义权重自动归一化到 100", () => {
    const normalized = normalizeWeights({
      potential: 1,
      school: 1,
      quality: 1,
      amenities: 1,
      finance: 1,
    });
    for (const value of Object.values(normalized)) {
      expect(value).toBeCloseTo(20, 5);
    }
    expect(
      Object.values(normalized).reduce((total, value) => total + value, 0),
    ).toBeCloseTo(100, 5);
  });

  it("全 0 权重被拒绝", () => {
    expect(() =>
      normalizeWeights({
        potential: 0,
        school: 0,
        quality: 0,
        amenities: 0,
        finance: 0,
      }),
    ).toThrow();
  });

  it("权重优先级：显式 weights > preset > 画像", () => {
    const profile = makeProfile();
    const byPreset = resolveWeights(profile, { preset: "school" });
    expect(byPreset.school).toBe(35);

    const explicit = resolveWeights(profile, {
      preset: "school",
      weights: {
        potential: 10,
        school: 10,
        quality: 50,
        amenities: 20,
        finance: 10,
      },
    });
    expect(explicit.quality).toBe(50);

    const fromProfile = resolveWeights(profile);
    expect(fromProfile.amenities).toBe(35);
  });
});
