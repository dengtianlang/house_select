import { describe, expect, it } from "vitest";
import {
  communityIdFromMarker,
  findCommunityEvaluation,
  resolveSelectedMarkerId,
  shouldClearCommunitySelection,
} from "@/client/dashboard-selection";
import { makeEvaluation, makePlateEvaluation } from "../fixtures/evaluations";

function plateWith(
  plateId: string,
  communities: Array<{ id: string; plateId?: string }>,
) {
  return makePlateEvaluation({
    plate: { id: plateId, name: `板块-${plateId}` },
    communities: communities.map((community) =>
      makeEvaluation({
        targetId: community.id,
        targetName: `小区-${community.id}`,
        plateId: community.plateId ?? plateId,
      }),
    ),
  });
}

describe("看板选中态纯函数", () => {
  describe("communityIdFromMarker", () => {
    it("解析小区 marker id", () => {
      expect(communityIdFromMarker("community:community-a")).toBe("community-a");
    });

    it("忽略板块与工作地 marker", () => {
      expect(communityIdFromMarker("plate:plate-a")).toBeNull();
      expect(communityIdFromMarker("workplace:workplace-a")).toBeNull();
    });

    it("空 id 或缺失前缀返回 null", () => {
      expect(communityIdFromMarker("community:")).toBeNull();
      expect(communityIdFromMarker("")).toBeNull();
      expect(communityIdFromMarker("community-a")).toBeNull();
    });
  });

  describe("resolveSelectedMarkerId", () => {
    it("小区优先于板块", () => {
      expect(resolveSelectedMarkerId("community-a", "plate-a")).toBe(
        "community:community-a",
      );
    });

    it("仅有板块时回退板块", () => {
      expect(resolveSelectedMarkerId(null, "plate-a")).toBe("plate:plate-a");
      expect(resolveSelectedMarkerId(undefined, "plate-a")).toBe("plate:plate-a");
    });

    it("均未选中返回 null", () => {
      expect(resolveSelectedMarkerId(null, null)).toBeNull();
      expect(resolveSelectedMarkerId(undefined, undefined)).toBeNull();
    });
  });

  describe("findCommunityEvaluation", () => {
    const plates = [
      plateWith("plate-a", [{ id: "community-a" }, { id: "community-b" }]),
      plateWith("plate-b", [{ id: "community-c" }]),
    ];

    it("跨板块查找小区评分", () => {
      const found = findCommunityEvaluation(plates, "community-c");
      expect(found?.targetId).toBe("community-c");
      expect(found?.plateId).toBe("plate-b");
    });

    it("小区缺失返回 null", () => {
      expect(findCommunityEvaluation(plates, "community-missing")).toBeNull();
      expect(findCommunityEvaluation(plates, null)).toBeNull();
      expect(findCommunityEvaluation(plates, undefined)).toBeNull();
    });

    it("忽略同 id 但非小区类型的条目", () => {
      const plate = makePlateEvaluation({
        plate: { id: "plate-a" },
        communities: [
          makeEvaluation({
            targetType: "plate",
            targetId: "community-a",
            plateId: "plate-a",
          }),
        ],
      });
      expect(findCommunityEvaluation([plate], "community-a")).toBeNull();
    });
  });

  describe("shouldClearCommunitySelection", () => {
    const community = makeEvaluation({ targetId: "community-a", plateId: "plate-a" });

    it("小区为空时需要清空", () => {
      expect(shouldClearCommunitySelection(null, new Set(["plate-a"]))).toBe(true);
    });

    it("所属板块不可见时需要清空", () => {
      expect(shouldClearCommunitySelection(community, new Set(["plate-b"]))).toBe(
        true,
      );
    });

    it("所属板块可见时保留选中", () => {
      expect(shouldClearCommunitySelection(community, new Set(["plate-a"]))).toBe(
        false,
      );
    });
  });
});
