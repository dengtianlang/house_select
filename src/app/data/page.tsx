import Link from "next/link";
import { ArrowLeft, Database, FileSpreadsheet, Sparkles } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function DataPlaceholderPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-3 pb-24 pt-6 lg:px-6 lg:pb-8">
      <div>
        <h1 className="text-lg font-semibold">数据中心（预留）</h1>
        <p className="text-xs text-muted-foreground">
          当前为 002 切片的占位说明页，不包含 003/004 的导入、补全与解析实现。
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Database className="size-4" />
              003 地理补全与导入导出
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs leading-relaxed text-muted-foreground">
            <p>高德 Web 服务通勤/POI 批量补全与缓存刷新队列。</p>
            <p>CSV/Excel 模板导入、按“名称 + 板块”幂等 Upsert。</p>
            <p>全库 JSON / SQLite 备份导出。</p>
            <p className="text-foreground">尚未实现，本切片不调用高德 Web 服务。</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <FileSpreadsheet className="size-4" />
              004 粘贴文本解析
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs leading-relaxed text-muted-foreground">
            <p>本地正则解析器 + 可选 OpenAI 兼容 LLM 深度提取。</p>
            <p>结构化 Diff 预览与人工确认后入库。</p>
            <p className="text-foreground">尚未实现，本切片无粘贴解析入口。</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 py-4 text-xs text-muted-foreground">
          <Sparkles className="size-4 text-primary" />
          现在可用的数据能力：001 本地 SQLite 种子库与 002 本地 API/可视化工作台。
          <Button asChild size="sm" variant="outline">
            <Link href="/">
              <ArrowLeft className="size-4" />
              返回看板
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
