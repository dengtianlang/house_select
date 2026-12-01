import { describe, expect, it } from "vitest";
import { PRESET_WEIGHTS } from "@/lib/scoring/constants";
import { findProfile } from "@/server/repositories/profile-repository";
import { listDistrictRows, listPlateRows } from "@/server/repositories/plate-repository";
import { listCommunityRowsByPlate } from "@/server/repositories/community-repository";
import { getSeedCounts } from "@/lib/seed/seed";
import { createTestDb } from "../helpers/db";

describe("种子库完整性", () => {
  it("行政区、板块、标杆小区、画像与缓存数量满足蓝图", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      expect(getSeedCounts(db)).toEqual({
        districts: 6,
        plates: 18,
        communities: 51,
        profiles: 1,
        geoCaches: 69,
      });

      const districts = listDistrictRows(db);
      expect(districts.map((row) => row.name).sort()).toEqual(
        ["东城", "丰台", "大兴", "朝阳", "海淀", "通州"].sort(),
      );
    } finally {
      close();
    }
  });

  it("每个板块 2–4 个标杆小区，精耕板块与参照板块均覆盖", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const plates = listPlateRows(db);
      const focused = plates.filter(
        (plate) =>
          !["plate-qinghe", "plate-lize", "plate-yizhuang"].includes(plate.id),
      );
      expect(focused).toHaveLength(15);

      for (const plate of plates) {
        const benchmarks = listCommunityRowsByPlate(db, plate.id, true);
        expect(benchmarks.length).toBeGreaterThanOrEqual(2);
        expect(benchmarks.length).toBeLessThanOrEqual(4);
      }

      for (const plate of focused) {
        expect(listCommunityRowsByPlate(db, plate.id, true)).toHaveLength(3);
      }
    } finally {
      close();
    }
  });

  it("默认画像字段、权重与工作地符合种子蓝图", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const profile = findProfile(db, "default");
      expect(profile).toBeDefined();
      expect(profile?.budgetMaxWan).toBe(800);
      expect(profile?.targetAreaSqm).toBe(70);
      expect(profile?.weights).toEqual(PRESET_WEIGHTS.commuter.weights);
      expect(profile?.workplaces).toHaveLength(2);
      expect(profile?.hardFilters.maxCommuteMinutes).toBe(75);
    } finally {
      close();
    }
  });
});
