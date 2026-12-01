"use client";

import type { UserProfileDTO } from "@/lib/scoring/types";
import { NumberField } from "./form-fields";

export interface BudgetSectionProps {
  profile: UserProfileDTO;
  onChange: (patch: Partial<UserProfileDTO>) => void;
}

export function BudgetSection({ profile, onChange }: BudgetSectionProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <NumberField
        id="budget-min"
        label="总价下限"
        value={profile.budgetMinWan}
        min={0}
        step={10}
        suffix="万"
        allowEmpty
        onChange={(value) => onChange({ budgetMinWan: value })}
      />
      <NumberField
        id="budget-max"
        label="总价上限"
        value={profile.budgetMaxWan}
        min={1}
        step={10}
        suffix="万"
        onChange={(value) => onChange({ budgetMaxWan: value ?? 0 })}
      />
      <NumberField
        id="target-area"
        label="目标居住面积"
        value={profile.targetAreaSqm}
        min={1}
        step={1}
        suffix="㎡"
        onChange={(value) => onChange({ targetAreaSqm: value ?? 0 })}
      />
      <NumberField
        id="preferred-year"
        label="偏好房龄起始年"
        value={profile.preferredMinYear}
        min={1900}
        max={2100}
        step={1}
        hint="用于“房龄与建筑形态”指标动态映射"
        onChange={(value) => onChange({ preferredMinYear: value ?? 2010 })}
      />
      <NumberField
        id="down-ratio"
        label="首付比例（0–1）"
        value={profile.downPaymentRatio}
        min={0}
        max={1}
        step={0.05}
        hint="0.3 表示 30%；若同时填写首付金额，金额优先"
        onChange={(value) => onChange({ downPaymentRatio: value ?? 0.3 })}
      />
      <NumberField
        id="down-amount"
        label="首付金额（可选）"
        value={profile.downPaymentWan}
        min={0}
        step={10}
        suffix="万"
        allowEmpty
        hint="一旦填写，月供按该金额计算"
        onChange={(value) => onChange({ downPaymentWan: value })}
      />
      <NumberField
        id="loan-years"
        label="贷款年限"
        value={profile.loanYears}
        min={1}
        max={50}
        step={1}
        suffix="年"
        onChange={(value) => onChange({ loanYears: value ?? 30 })}
      />
      <NumberField
        id="interest-rate"
        label="年化贷款利率"
        value={profile.interestRate}
        min={0}
        max={20}
        step={0.05}
        suffix="%"
        onChange={(value) => onChange({ interestRate: value ?? 3.5 })}
      />
      <NumberField
        id="max-monthly"
        label="月供承受上限"
        value={profile.maxMonthlyPay}
        min={1}
        step={100}
        suffix="元/月"
        onChange={(value) => onChange({ maxMonthlyPay: value ?? 0 })}
      />
    </div>
  );
}
