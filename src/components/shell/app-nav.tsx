"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Database,
  GitCompareArrows,
  LayoutDashboard,
  UserRound,
} from "lucide-react";
import {
  COMPARE_CHANGE_EVENT,
  MAX_COMPARE,
  readCompareDraft,
} from "@/client/compare-store";
import { cn } from "@/client/utils";
import { useEffect, useState } from "react";

const NAV_ITEMS = [
  { href: "/", label: "看板", icon: LayoutDashboard },
  { href: "/compare", label: "对比", icon: GitCompareArrows },
  { href: "/profile", label: "画像", icon: UserRound },
  { href: "/data", label: "数据", icon: Database },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/" || pathname.startsWith("/plates/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function CompareCountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      className="ml-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-primary-foreground"
      aria-label={`对比栏已选 ${count} 个，最多 ${MAX_COMPARE} 个`}
    >
      {count}
    </span>
  );
}

export function AppNav() {
  const pathname = usePathname();
  const [compareCount, setCompareCount] = useState(0);

  useEffect(() => {
    const refresh = () => setCompareCount(readCompareDraft().length);
    refresh();
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key.includes("compareTargets")) {
        refresh();
      }
    };
    window.addEventListener(COMPARE_CHANGE_EVENT, refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(COMPARE_CHANGE_EVENT, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 hidden border-b bg-background/95 backdrop-blur lg:block">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-5">
          <Link href="/" className="flex min-w-0 items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
              京
            </span>
            <span className="truncate text-sm font-semibold tracking-tight">
              北京买房决策工作台
            </span>
            <span className="hidden rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground xl:inline">
              本地优先
            </span>
          </Link>
          <nav aria-label="主导航" className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon className="size-4" />
                  {item.label}
                  {item.href === "/compare" ? (
                    <CompareCountBadge count={compareCount} />
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <nav
        aria-label="移动端主导航"
        className="fixed inset-x-0 bottom-0 z-[60] border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
                aria-current={active ? "page" : undefined}
              >
                <Icon className="size-5" />
                <span className="flex items-center">
                  {item.label}
                  {item.href === "/compare" ? (
                    <CompareCountBadge count={compareCount} />
                  ) : null}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
