"use client";

import * as React from "react";
import {
  ClipboardPaste,
  Database,
  Download,
  MapPin,
  Upload,
} from "lucide-react";
import type { GeoTargetStatus } from "@/client/types";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PasteParserWorkspace } from "@/components/parser/paste-parser-workspace";
import { CapabilityCard } from "./capability-card";
import { ExportPanel } from "./export-panel";
import { GeoEnrichmentPanel } from "./geo-enrichment-panel";
import { ImportPanel } from "./import-panel";
import { ManualGeoDrawer } from "./manual-geo-drawer";
import { useDataCenter } from "./use-data-center";

/** `/data` 数据中心：粘贴解析、地理补全、导入与导出。 */
export function DataCenterPage() {
  const data = useDataCenter();
  const [manualTarget, setManualTarget] =
    React.useState<GeoTargetStatus | null>(null);
  const [manualOpen, setManualOpen] = React.useState(false);

  function openManual(target: GeoTargetStatus) {
    setManualTarget(target);
    setManualOpen(true);
  }

  return (
    <div className="mx-auto min-w-0 max-w-[1400px] space-y-3 px-3 pb-24 pt-4 lg:px-6 lg:pb-8">
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            <Database className="size-5 text-primary" />
            数据中心
          </h1>
          <p className="text-xs text-muted-foreground">
            粘贴文本解析、高德地理补全、CSV/Excel 导入与全库备份导出；无 Key 时全部降级可用。
          </p>
        </div>
      </header>

      {data.error ? (
        <Alert variant="destructive">
          <AlertTitle>操作未完成</AlertTitle>
          <AlertDescription className="break-words">{data.error}</AlertDescription>
        </Alert>
      ) : null}

      {data.notice ? (
        <Alert variant="success">
          <AlertTitle>操作完成</AlertTitle>
          <AlertDescription className="break-words">{data.notice}</AlertDescription>
        </Alert>
      ) : null}

      <CapabilityCard status={data.status} loading={data.loading} />

      <Tabs defaultValue="geo" className="min-w-0">
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4">
          <TabsTrigger value="paste">
            <ClipboardPaste className="mr-1 size-3.5" />
            粘贴解析
          </TabsTrigger>
          <TabsTrigger value="geo">
            <MapPin className="mr-1 size-3.5" />
            地理补全
          </TabsTrigger>
          <TabsTrigger value="import">
            <Upload className="mr-1 size-3.5" />
            导入
          </TabsTrigger>
          <TabsTrigger value="export">
            <Download className="mr-1 size-3.5" />
            导出
          </TabsTrigger>
        </TabsList>

        <TabsContent value="paste" className="min-w-0">
          <PasteParserWorkspace onCommitted={() => void data.reload()} />
        </TabsContent>

        <TabsContent value="geo" className="min-w-0">
          <GeoEnrichmentPanel
            status={data.status}
            targets={data.targets}
            enriching={data.enriching}
            result={data.enrichmentResult}
            onRun={data.enrich}
            onManualEdit={openManual}
          />
        </TabsContent>

        <TabsContent value="import" className="min-w-0">
          <ImportPanel
            preview={data.preview}
            previewLoading={data.previewLoading}
            importing={data.importing}
            downloading={data.downloading}
            onPreview={data.previewImport}
            onCommit={data.commitPreview}
            onReset={data.resetPreview}
            onDownloadTemplate={data.downloadTemplate}
          />
        </TabsContent>

        <TabsContent value="export" className="min-w-0">
          <ExportPanel
            downloading={data.downloading}
            onExport={data.exportFile}
          />
        </TabsContent>
      </Tabs>

      <ManualGeoDrawer
        target={manualTarget}
        workplaces={data.status?.workplaces}
        open={manualOpen}
        onOpenChange={setManualOpen}
        onSubmit={data.saveManual}
        saving={data.savingManual}
      />
    </div>
  );
}
