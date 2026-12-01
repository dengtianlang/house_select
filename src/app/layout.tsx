import type { ReactNode } from "react";
import type { Metadata } from "next";
import { AppNav } from "@/components/shell/app-nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "北京楼市个人买房决策工作台",
  description: "Local-First 北京购房决策分析工作台",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-dvh">
        <AppNav />
        <main className="min-w-0">{children}</main>
      </body>
    </html>
  );
}
