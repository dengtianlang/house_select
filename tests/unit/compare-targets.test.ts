import { describe, expect, it, beforeEach } from "vitest";
import {
  MAX_COMPARE,
  targetKey,
  parseCompareTargets,
  readCompareDraft,
  removeCompareTarget,
  serializeCompareTargets,
  upsertCompareTarget,
  writeCompareDraft,
  COMPARE_STORAGE_KEY,
} from "@/client/compare-store";

describe("对比目标解析与草稿", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("解析 plate/community 混排并序列化", () => {
    const parsed = parseCompareTargets("plate:plate-wangjing,community:community-wangjing-02");
    expect(parsed.targets).toEqual([
      { type: "plate", id: "plate-wangjing" },
      { type: "community", id: "community-wangjing-02" },
    ]);
    expect(serializeCompareTargets(parsed.targets)).toBe(
      "plate:plate-wangjing,community:community-wangjing-02",
    );
  });

  it("去重并截断到 4 个", () => {
    const parsed = parseCompareTargets(
      "plate:a,plate:a,plate:b,plate:c,plate:d,plate:e",
    );
    expect(parsed.targets).toHaveLength(MAX_COMPARE);
    expect(parsed.truncated).toBe(true);
    expect(parsed.targets.map(targetKey)).toEqual([
      "plate:a",
      "plate:b",
      "plate:c",
      "plate:d",
    ]);
  });

  it("非法条目进入 invalid 列表", () => {
    const parsed = parseCompareTargets("foo,plate:,community:ok,bar:baz");
    expect(parsed.targets).toEqual([{ type: "community", id: "ok" }]);
    expect(parsed.invalid).toHaveLength(3);
  });

  it("upsert 尊重 4 个上限，remove 清理目标", () => {
    let targets = parseCompareTargets("plate:a,plate:b,plate:c,plate:d").targets;
    const limited = upsertCompareTarget(targets, { type: "plate", id: "e" });
    expect(limited.limited).toBe(true);
    expect(limited.targets).toHaveLength(4);

    targets = removeCompareTarget(targets, "plate:b");
    expect(targets.map(targetKey)).toEqual([
      "plate:a",
      "plate:c",
      "plate:d",
    ]);
  });

  it("localStorage 草稿读写", () => {
    const targets = [
      { type: "plate" as const, id: "plate-wangjing" },
      { type: "community" as const, id: "community-wangjing-02" },
    ];
    writeCompareDraft(targets);
    expect(window.localStorage.getItem(COMPARE_STORAGE_KEY)).toBe(
      "plate:plate-wangjing,community:community-wangjing-02",
    );
    expect(readCompareDraft()).toEqual(targets);
  });
});
