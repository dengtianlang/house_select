import { resolveSchoolCard } from "./school-card";
import {
  formatBudgetRejection,
  formatBuiltYearRejection,
  formatCommuteRejection,
  formatDistrictRejection,
  formatSchoolRiskRejection,
  formatTagRejection,
} from "./rejections";
import type {
  EvaluationContext,
  HardFilterCheck,
  HardFilterResult,
} from "./types";

function makeCheck(
  status: HardFilterCheck["status"],
  detail: string,
): HardFilterCheck {
  return { status, detail };
}

export function evaluateHardFilters(
  context: EvaluationContext,
): HardFilterResult {
  const { profile, plate, community, geo } = context;
  const checks: HardFilterResult["checks"] = {
    budget: makeCheck("skipped", "未执行"),
    district: makeCheck("skipped", "未执行"),
    schoolRisk: makeCheck("skipped", "未执行"),
    commute: makeCheck("skipped", "未执行"),
    tags: makeCheck("skipped", "未执行"),
    builtYear: makeCheck("skipped", "未执行"),
  };
  const rejectionReasons: string[] = [];
  const skippedChecks: string[] = [];

  const avgPriceSqm = community?.avgPriceSqm ?? plate.avgPriceSqm;

  // 1. 预算购买力
  if (!Number.isFinite(avgPriceSqm) || avgPriceSqm <= 0) {
    checks.budget = makeCheck("fail", "均价缺失，无法校验预算购买力");
    rejectionReasons.push(`${checks.budget.detail}`);
  } else {
    const requiredWan = (profile.targetAreaSqm * avgPriceSqm) / 10_000;
    const bufferedBudgetWan = profile.budgetMaxWan * 1.1;
    if (requiredWan <= bufferedBudgetWan) {
      checks.budget = makeCheck(
        "pass",
        `目标最小面积总价 ${requiredWan.toFixed(2)} 万元 ≤ 预算缓冲上限 ${bufferedBudgetWan.toFixed(2)} 万元`,
      );
    } else {
      const reason = formatBudgetRejection({
        targetAreaSqm: profile.targetAreaSqm,
        avgPriceSqm,
        requiredWan,
        budgetMaxWan: profile.budgetMaxWan,
        bufferedBudgetWan,
      });
      checks.budget = makeCheck("fail", reason);
      rejectionReasons.push(reason);
    }
  }

  // 2. 行政区白名单
  if (profile.hardFilters.allowedDistricts.length === 0) {
    checks.district = makeCheck("pass", "未限制行政区");
  } else if (profile.hardFilters.allowedDistricts.includes(plate.districtId)) {
    checks.district = makeCheck("pass", `行政区 ${plate.districtId} 在白名单内`);
  } else {
    const districtName = context.districtName ?? plate.districtId;
    const reason = formatDistrictRejection(districtName);
    checks.district = makeCheck("fail", reason);
    rejectionReasons.push(reason);
  }

  // 3. 学区风险标签
  const schoolCard = resolveSchoolCard(community, plate);
  if (profile.hardFilters.excludedSchoolRiskTags.length === 0) {
    checks.schoolRisk = makeCheck("skipped", "未配置排除学区风险标签");
    skippedChecks.push("学区风险标签：未配置排除学区风险标签");
  } else if (schoolCard.riskTags === null) {
    checks.schoolRisk = makeCheck("skipped", "小区与板块均无学区卡片");
    skippedChecks.push("学区风险标签：小区与板块均无学区卡片");
  } else {
    const matched = schoolCard.riskTags.filter((tag) =>
      profile.hardFilters.excludedSchoolRiskTags.includes(tag),
    );
    if (matched.length > 0) {
      const reason = formatSchoolRiskRejection(matched);
      checks.schoolRisk = makeCheck("fail", reason);
      rejectionReasons.push(reason);
    } else {
      checks.schoolRisk = makeCheck("pass", "未命中排除学区风险标签");
    }
  }

  // 4. 最大单程通勤
  const maxCommuteMinutes = profile.hardFilters.maxCommuteMinutes;
  if (profile.workplaces.length === 0) {
    checks.commute = makeCheck("skipped", "未配置工作地");
    skippedChecks.push("通勤：未配置工作地");
  } else if (maxCommuteMinutes === null || maxCommuteMinutes <= 0) {
    checks.commute = makeCheck("skipped", "未配置最大通勤上限");
    skippedChecks.push("通勤：未配置最大通勤上限");
  } else if (geo.commuteResult === null) {
    checks.commute = makeCheck("skipped", "无通勤缓存数据");
    skippedChecks.push("通勤：无缓存数据");
  } else {
    const commuteById = new Map(
      geo.commuteResult.workplaces.map((entry) => [
        entry.workplaceId,
        entry.minutes,
      ]),
    );
    const available = profile.workplaces.filter((workplace) =>
      commuteById.has(workplace.id),
    );

    if (available.length === 0) {
      checks.commute = makeCheck("skipped", "缓存中无当前工作地耗时");
      skippedChecks.push("通勤：缓存中无当前工作地耗时");
    } else {
      const violations: string[] = [];
      for (const workplace of available) {
        const minutes = commuteById.get(workplace.id) as number;
        if (minutes > maxCommuteMinutes) {
          violations.push(
            formatCommuteRejection(workplace.name, minutes, maxCommuteMinutes),
          );
        }
      }
      if (violations.length > 0) {
        checks.commute = makeCheck("fail", violations.join("；"));
        rejectionReasons.push(...violations);
      } else {
        const missing = profile.workplaces
          .filter((workplace) => !commuteById.has(workplace.id))
          .map((workplace) => workplace.name);
        checks.commute = makeCheck(
          "pass",
          missing.length > 0
            ? `已有工作地通勤均 ≤ 上限；缺少：${missing.join("、")}`
            : "全部工作地通勤 ≤ 上限",
        );
      }
    }
  }

  // 5. 居住硬伤标签
  if (profile.hardFilters.excludedTags.length === 0) {
    checks.tags = makeCheck("skipped", "未配置排除标签");
    skippedChecks.push("居住硬伤：未配置排除标签");
  } else if (community?.pitfallTags === null || community?.pitfallTags === undefined) {
    checks.tags = makeCheck("skipped", "小区避坑标签未采集");
    skippedChecks.push("居住硬伤：小区避坑标签未采集");
  } else {
    const matched = community.pitfallTags.filter((tag) =>
      profile.hardFilters.excludedTags.includes(tag),
    );
    if (matched.length > 0) {
      const reason = formatTagRejection(matched);
      checks.tags = makeCheck("fail", reason);
      rejectionReasons.push(reason);
    } else {
      checks.tags = makeCheck("pass", "未命中排除标签");
    }
  }

  // 6. 房龄硬下限
  const minBuiltYear = profile.hardFilters.minBuiltYear;
  if (minBuiltYear === null) {
    checks.builtYear = makeCheck("skipped", "未配置房龄下限");
    skippedChecks.push("房龄：未配置下限");
  } else if (community?.builtYear === null || community?.builtYear === undefined) {
    checks.builtYear = makeCheck("skipped", "小区房龄未采集");
    skippedChecks.push("房龄：小区房龄未采集");
  } else if (community.builtYear < minBuiltYear) {
    const reason = formatBuiltYearRejection(community.builtYear, minBuiltYear);
    checks.builtYear = makeCheck("fail", reason);
    rejectionReasons.push(reason);
  } else {
    checks.builtYear = makeCheck("pass", `建成年份 ${community.builtYear} ≥ ${minBuiltYear}`);
  }

  return {
    passed: rejectionReasons.length === 0,
    rejectionReasons,
    skippedChecks,
    checks,
  };
}
