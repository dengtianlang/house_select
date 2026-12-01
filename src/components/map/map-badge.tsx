import { MapPinned } from "lucide-react";
import type { MapCapability } from "@/client/types";
import { cn } from "@/client/utils";
import { mapBadgeText } from "@/client/map-capability";
import { Badge } from "@/components/ui/badge";

export function MapBadge({ capability }: { capability: MapCapability }) {
  const isAmap = capability.mode === "amap";
  return (
    <Badge
      variant={isAmap ? "outline" : "warning"}
      className={cn(
        "absolute left-3 top-3 z-20 gap-1 shadow-sm",
        isAmap
          ? "border-emerald-300 bg-background/95 text-emerald-700"
          : "border-amber-300 bg-background/95 text-amber-800",
      )}
    >
      <MapPinned className="size-3" />
      {mapBadgeText(capability)}
    </Badge>
  );
}
