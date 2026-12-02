import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ImportPreviewResult } from "@/client/types";
import { ImportPreview } from "@/components/data/import-preview";

const WITH_ERRORS: ImportPreviewResult = {
  totalRows: 3,
  validRows: 1,
  createdCount: 1,
  updatedCount: 0,
  unchangedCount: 0,
  coordConvertedCount: 1,
  errors: [
    { row: 2, field: "avg_price_sqm", message: "必须为正整数" },
    { row: 3, field: "name", message: "小区名称不能为空" },
  ],
};

const NO_ERRORS: ImportPreviewResult = {
  totalRows: 2,
  validRows: 2,
  createdCount: 0,
  updatedCount: 0,
  unchangedCount: 2,
  coordConvertedCount: 0,
  errors: [],
};

describe("导入预览", () => {
  it("展示新增/更新/未变/纠偏统计与行级错误表", () => {
    render(<ImportPreview preview={WITH_ERRORS} fileName="bad.csv" />);

    expect(screen.getByText("总行数 3")).toBeInTheDocument();
    expect(screen.getByText("有效行 1")).toBeInTheDocument();
    expect(screen.getByText("新增 1")).toBeInTheDocument();
    expect(screen.getByText("更新 0")).toBeInTheDocument();
    expect(screen.getByText("未变 0")).toBeInTheDocument();
    expect(screen.getByText("坐标纠偏 1")).toBeInTheDocument();
    expect(screen.getByText("文件：bad.csv")).toBeInTheDocument();

    const table = screen.getByRole("table");
    expect(table).toHaveClass("min-w-[560px]");
    expect(table.parentElement).toHaveClass("overflow-x-auto");

    // 首列（行号）sticky，保证移动端横滑时可定位。
    const firstRowCells = table.querySelectorAll("tbody tr:first-child td");
    expect(firstRowCells[0]).toHaveClass("sticky", "left-0");
    expect(firstRowCells[1]).toHaveTextContent("avg_price_sqm");
    expect(firstRowCells[2]).toHaveTextContent("必须为正整数");
  });

  it("无错误时展示通过提示且不渲染错误表", () => {
    render(<ImportPreview preview={NO_ERRORS} />);
    expect(screen.getByText("预检通过，无错误")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
