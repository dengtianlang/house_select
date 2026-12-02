"use client";

import type { ParseCommitResponse } from "@/client/types";
import { useMediaQuery } from "@/client/use-media-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { PasteParserWorkspace } from "./paste-parser-workspace";

export interface ParserEntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plateId: string;
  plateName: string;
  onCommitted?: (message: string, result: ParseCommitResponse) => void;
}

/**
 * `/plates/[id]` 快速导入容器：≥1024px 使用 Dialog，移动端使用 Vaul 底部抽屉。
 * 通过受控状态与媒体查询切换，不依赖 lg:hidden 隐藏 portal 内容。
 */
export function ParserEntryDialog({
  open,
  onOpenChange,
  plateId,
  plateName,
  onCommitted,
}: ParserEntryDialogProps) {
  const isDesktop = useMediaQuery("(min-width:1024px)");
  if (!open) return null;

  const workspace = (
    <PasteParserWorkspace
      defaultPlateId={plateId}
      defaultPlateName={plateName}
      diffMode="inline"
      onCommitted={(result) => {
        onCommitted?.(
          result.targetMode === "create"
            ? "已通过粘贴解析新增标杆小区，板块评估已刷新。"
            : "已通过粘贴解析更新小区，板块评估已刷新。",
          result,
        );
        onOpenChange(false);
      }}
    />
  );

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="w-[min(94vw,760px)] max-h-[90dvh]">
          <DialogHeader>
            <DialogTitle>粘贴文本快速导入 · {plateName}</DialogTitle>
            <DialogDescription>
              默认绑定当前板块；解析结果先经 Diff 预览，勾选确认后写入本地数据库。
            </DialogDescription>
          </DialogHeader>
          {workspace}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <DrawerContent className="max-h-[94dvh]">
        <DrawerHeader className="pb-1">
          <DrawerTitle className="text-sm">粘贴文本快速导入 · {plateName}</DrawerTitle>
          <DrawerDescription className="break-words">
            默认绑定当前板块；上下滑动查看 Diff，勾选确认后写入。
          </DrawerDescription>
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {workspace}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
