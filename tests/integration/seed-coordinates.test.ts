import { describe, expect, it } from "vitest";
import { communities } from "@/lib/db/schema";
import { latSchema, lngSchema } from "@/lib/validation/common";
import { findProfile } from "@/server/repositories/profile-repository";
import { listPlateRows } from "@/server/repositories/plate-repository";
import { createTestDb } from "../helpers/db";

describe("种子数据 GCJ-02 坐标合规", () => {
  it("全部板块中心点位于北京合理经纬度区间", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      for (const plate of listPlateRows(db)) {
        expect(plate.coordSystem).toBe("gcj02");
        expect(lngSchema.safeParse(plate.centerLng).success).toBe(true);
        expect(latSchema.safeParse(plate.centerLat).success).toBe(true);
      }
    } finally {
      close();
    }
  });

  it("全部小区坐标（含空值）位于北京范围内", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const rows = db.select().from(communities).all();
      expect(rows).toHaveLength(51);
      for (const row of rows) {
        expect(row.coordSystem).toBe("gcj02");
        if (row.lng !== null) {
          expect(lngSchema.safeParse(row.lng).success).toBe(true);
        }
        if (row.lat !== null) {
          expect(latSchema.safeParse(row.lat).success).toBe(true);
        }
      }
    } finally {
      close();
    }
  });

  it("默认画像工作地坐标为 GCJ-02", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const profile = findProfile(db, "default");
      for (const workplace of profile?.workplaces ?? []) {
        expect(lngSchema.safeParse(workplace.lng).success).toBe(true);
        expect(latSchema.safeParse(workplace.lat).success).toBe(true);
        expect(workplace.mode).toMatch(/transit|driving/);
      }
    } finally {
      close();
    }
  });
});
