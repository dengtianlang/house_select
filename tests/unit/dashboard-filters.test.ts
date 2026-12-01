import { describe, expect, it } from "vitest";
import { filterPlateEvaluations } from "@/client/dashboard-filters";
import { makeEvaluation, makePlateEvaluation } from "../fixtures/evaluations";

function plateWith(
  id: string,
  name: string,
  districtId: string,
  passed: boolean,
  communityNames: string[],
) {
  const communities = communityNames.map((communityName, index) =>
    makeEvaluation({
      targetId: `community-${id}-${index}`,
      targetName: communityName,
      passedHardFilters: passed,
    }),
  );
  return makePlateEvaluation({
    plate: { id, name, districtId },
    representative: {
      targetId: communities[0].targetId,
      targetName: communities[0].targetName,
      passedHardFilters: passed,
    },
    communities,
  });
}

describe("看板筛选纯函数", () => {
  const plates = [
    plateWith("plate-wangjing", "望京", "district-chaoyang", true, [
      "融科橄榄城",
      "保利中央公园",
    ]),
    plateWith("plate-hepingli", "和平里", "district-dongcheng", true, [
      "和平里一区",
    ]),
    plateWith("plate-liyuan", "梨园", "district-tongzhou", false, [
      "京贸国际城",
    ]),
  ];

  it("按行政区筛选", () => {
    const result = filterPlateEvaluations(plates, {
      districtId: "district-dongcheng",
      keyword: "",
      viewMode: "all",
    });
    expect(result.map((plate) => plate.plate.name)).toEqual(["和平里"]);
  });

  it("关键词匹配板块名或标杆小区名", () => {
    const byPlate = filterPlateEvaluations(plates, {
      districtId: "all",
      keyword: "望京",
      viewMode: "all",
    });
    expect(byPlate.map((plate) => plate.plate.name)).toEqual(["望京"]);

    const byCommunity = filterPlateEvaluations(plates, {
      districtId: "all",
      keyword: "京贸",
      viewMode: "all",
    });
    expect(byCommunity.map((plate) => plate.plate.name)).toEqual(["梨园"]);
  });

  it("pass 视图只保留通过硬门槛的板块", () => {
    const pass = filterPlateEvaluations(plates, {
      districtId: "all",
      keyword: "",
      viewMode: "pass",
    });
    expect(pass.map((plate) => plate.plate.name)).toEqual(["望京", "和平里"]);

    const all = filterPlateEvaluations(plates, {
      districtId: "all",
      keyword: "",
      viewMode: "all",
    });
    expect(all).toHaveLength(3);
  });
});
