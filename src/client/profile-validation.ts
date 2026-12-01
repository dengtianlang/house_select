import type { UserProfileDTO } from "@/lib/scoring/types";
import { latSchema, lngSchema } from "@/lib/validation/common";

export function validateProfile(profile: UserProfileDTO): string | null {
  if (profile.budgetMaxWan <= 0) return "总价上限必须大于 0";
  if (
    profile.budgetMinWan !== null &&
    profile.budgetMaxWan !== null &&
    profile.budgetMinWan > profile.budgetMaxWan
  ) {
    return "总价下限不能大于上限";
  }
  if (profile.targetAreaSqm <= 0) return "目标面积必须大于 0";
  if (profile.maxMonthlyPay <= 0) return "月供上限必须大于 0";
  if (profile.loanYears <= 0) return "贷款年限必须大于 0";
  if (profile.interestRate < 0 || profile.interestRate > 20) {
    return "贷款利率应在 0–20% 之间";
  }
  const weightSum = Object.values(profile.weights).reduce(
    (sum, value) => sum + value,
    0,
  );
  if (weightSum <= 0) return "5 个维度权重不能全部为 0";
  for (const workplace of profile.workplaces) {
    if (!lngSchema.safeParse(workplace.lng).success) {
      return `工作地“${workplace.name}”经度超出北京合理范围`;
    }
    if (!latSchema.safeParse(workplace.lat).success) {
      return `工作地“${workplace.name}”纬度超出北京合理范围`;
    }
  }
  return null;
}
