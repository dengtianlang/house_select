"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, Save } from "lucide-react";
import { api, ApiClientError } from "@/client/api";
import type { CommuteCacheStatus, DistrictSummary } from "@/client/types";
import { formatWan } from "@/client/format";
import { validateProfile } from "@/client/profile-validation";
import type { ProfilePatchInput } from "@/lib/validation/profile";
import type {
  DimensionWeights,
  HardFilters,
  UserProfileDTO,
  Workplace,
} from "@/lib/scoring/types";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BudgetSection } from "./budget-section";
import { HardFilterEditor } from "./hard-filter-editor";
import { SectionCard } from "./form-fields";
import { WeightsEditor } from "./weights-editor";
import { WorkplaceEditor } from "./workplace-editor";

export function ProfilePage() {
  const [profile, setProfile] = React.useState<UserProfileDTO | null>(null);
  const [commuteCache, setCommuteCache] = React.useState<CommuteCacheStatus | null>(
    null,
  );
  const [districts, setDistricts] = React.useState<DistrictSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [setupHint, setSetupHint] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    setSetupHint(null);
    try {
      const [profileResponse, platesResponse] = await Promise.all([
        api.getProfile(),
        api.getPlates(),
      ]);
      setProfile(profileResponse.profile);
      setCommuteCache(profileResponse.commuteCache);
      setDistricts(platesResponse.districts);
    } catch (caught) {
      const health = await api.health().catch(() => null);
      if (health && !health.seeded) {
        setSetupHint(health.hint ?? "本地数据库尚未初始化，请先执行 npm run db:seed。");
      } else {
        setError(
          caught instanceof ApiClientError ? caught.message : "画像加载失败",
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  function patchProfile(patch: Partial<UserProfileDTO>) {
    setSuccess(null);
    setProfile((current) => (current ? { ...current, ...patch } : current));
  }

  function patchHardFilters(patch: Partial<HardFilters>) {
    setSuccess(null);
    setProfile((current) =>
      current
        ? { ...current, hardFilters: { ...current.hardFilters, ...patch } }
        : current,
    );
  }

  function setWorkplaces(workplaces: Workplace[]) {
    setSuccess(null);
    setProfile((current) => (current ? { ...current, workplaces } : current));
  }

  function setWeights(weights: DimensionWeights) {
    setSuccess(null);
    setProfile((current) => (current ? { ...current, weights } : current));
  }

  async function handleSave() {
    if (!profile) return;
    const validationError = validateProfile(profile);
    if (validationError) {
      setError(validationError);
      setSuccess(null);
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const patch: ProfilePatchInput = {
        name: profile.name,
        budgetMinWan: profile.budgetMinWan,
        budgetMaxWan: profile.budgetMaxWan,
        targetAreaSqm: profile.targetAreaSqm,
        downPaymentRatio: profile.downPaymentRatio,
        downPaymentWan: profile.downPaymentWan,
        loanYears: profile.loanYears,
        interestRate: profile.interestRate,
        maxMonthlyPay: profile.maxMonthlyPay,
        preferredMinYear: profile.preferredMinYear,
        workplaces: profile.workplaces,
        weights: profile.weights,
        hardFilters: profile.hardFilters,
      };
      const response = await api.updateProfile(patch);
      setProfile(response.profile);
      setCommuteCache(response.commuteCache);
      setSuccess("画像已保存，看板与对比将立即使用新阈值。");
      window.dispatchEvent(new CustomEvent("house:profile-change"));
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "画像保存失败");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-3 p-4 pb-24 lg:pb-8">
        <Skeleton className="h-10 w-52" />
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (setupHint || !profile) {
    return (
      <div className="mx-auto max-w-2xl p-4 pb-24 lg:pb-8">
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>{setupHint ? "本地数据库未就绪" : "画像加载失败"}</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>{setupHint ?? error}</p>
            {setupHint ? (
              <pre className="overflow-x-auto rounded-md bg-background/70 p-2 text-[11px]">
                npm run db:migrate
                {"\n"}
                npm run db:seed
              </pre>
            ) : null}
            <Button type="button" size="sm" onClick={() => void load()}>
              <RefreshCw className="size-4" />
              重试
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 pb-24 pt-4 lg:px-6 lg:pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold">买房画像与硬门槛</h1>
          <p className="text-xs text-muted-foreground">
            预算 {formatWan(profile.budgetMaxWan)} · 目标面积{" "}
            {profile.targetAreaSqm.toFixed(1)}㎡ · 保存后全站立即生效
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => void handleSave()}
          disabled={saving}
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          保存画像
        </Button>
      </div>

      {commuteCache && !commuteCache.available ? (
        <Alert variant="warning">
          <AlertTriangle />
          <AlertTitle>当前工作地暂无通勤缓存</AlertTitle>
          <AlertDescription>
            通勤指标将按缺失处理（不计 0 分），通勤硬门槛会跳过。可在 003 地理补全上线后自动校准，或等待后台缓存。
            <br />
            缓存键：{commuteCache.workplaceHash.slice(0, 12)}…
          </AlertDescription>
        </Alert>
      ) : null}

      {success ? (
        <Alert variant="success">
          <CheckCircle2 />
          <AlertTitle>保存成功</AlertTitle>
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>无法保存或加载</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid min-w-0 gap-3 lg:grid-cols-2">
        <SectionCard
          title="预算与贷款"
          description="客观指标会动态绑定这些个人阈值；首付金额填写时优先于比例。"
        >
          <BudgetSection profile={profile} onChange={patchProfile} />
        </SectionCard>

        <SectionCard
          title="工作地与权重"
          description="支持 1–2 个工作地；单工作地权重自动为 1.0，双人按比例归一化。"
        >
          <WorkplaceEditor workplaces={profile.workplaces} onChange={setWorkplaces} />
        </SectionCard>

        <SectionCard
          title="硬门槛条件"
          description="这些条件在加权排名前执行，命中即淘汰并保留原因。"
        >
          <HardFilterEditor
            districts={districts}
            hardFilters={profile.hardFilters}
            onChange={patchHardFilters}
          />
        </SectionCard>

        <SectionCard
          title="默认评分权重"
          description="看板仍可临时试算；这里保存的是画像默认权重。"
        >
          <WeightsEditor weights={profile.weights} onChange={setWeights} />
        </SectionCard>
      </div>
    </div>
  );
}
