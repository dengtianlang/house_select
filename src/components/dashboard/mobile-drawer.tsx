"use client";

import * as React from "react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";

export function MobileDrawer({
  children,
  headerExtra,
  snapPoint: controlledSnapPoint,
  onSnapPointChange,
}: {
  children: React.ReactNode;
  headerExtra?: React.ReactNode;
  snapPoint?: number | string | null;
  onSnapPointChange?: (value: number | string | null) => void;
}) {
  const [internalSnapPoint, setInternalSnapPoint] = React.useState<
    number | string | null
  >(0.3);
  const snapPoint =
    controlledSnapPoint !== undefined ? controlledSnapPoint : internalSnapPoint;
  const setSnapPoint = onSnapPointChange ?? setInternalSnapPoint;

  return (
    <Drawer
      open
      modal={false}
      shouldScaleBackground={false}
      snapPoints={[0.3, 0.6, 0.92]}
      activeSnapPoint={snapPoint}
      setActiveSnapPoint={setSnapPoint}
      fadeFromIndex={0}
    >
      <DrawerContent className="max-h-[92dvh] lg:hidden">
        <DrawerHeader className="pb-1">
          <DrawerTitle className="text-sm">板块筛选与调权</DrawerTitle>
          <DrawerDescription>
            上滑展开排行榜，地图仍可点击；选择 2–4 个标的进入横向对比。
          </DrawerDescription>
        </DrawerHeader>
        {headerExtra ? <div className="px-3 pb-2">{headerExtra}</div> : null}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(4rem+env(safe-area-inset-bottom))]">
          {children}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
