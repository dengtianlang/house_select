import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "北京楼市个人买房决策工作台",
  description: "Local-First 北京购房决策分析工作台",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
