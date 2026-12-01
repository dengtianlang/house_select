"use client";

import * as React from "react";
import {
  getCoreRowModel,
  useLegacyTable,
  type LegacyColumnDef,
} from "@tanstack/react-table/legacy";
import { flexRender } from "@tanstack/react-table/flex-render";
import type { CompareItem } from "@/client/types";
import {
  buildMatrixRows,
  isBestCell,
  type MatrixCellData,
  type MatrixRow,
} from "@/client/compare-transforms";
import { cn } from "@/client/utils";

function cellClass(cell: MatrixCellData, best: boolean): string {
  return cn(
    "min-w-[140px] border-b border-l px-2 py-1.5 align-top text-[11px] leading-relaxed",
    best && "bg-success/10 font-medium",
    cell.tone === "destructive" && "text-destructive",
    cell.tone === "success" && "text-success",
    cell.tone === "muted" && "text-muted-foreground",
  );
}

function Cell({ cell, best }: { cell: MatrixCellData; best: boolean }) {
  return (
    <div className={cellClass(cell, best)} title={cell.missing ?? undefined}>
      <span className="break-words">{cell.display}</span>
      {cell.missing ? (
        <span className="mt-0.5 block text-[10px] text-muted-foreground">
          {cell.missing}
        </span>
      ) : null}
    </div>
  );
}

export function MetricsMatrix({ items }: { items: CompareItem[] }) {
  const rows = React.useMemo(() => buildMatrixRows(items), [items]);

  const columns = React.useMemo<LegacyColumnDef<MatrixRow>[]>(
    () => [
      {
        id: "label",
        header: "指标",
        cell: (info) => (
          <div className="border-b px-2 py-1.5 text-[11px] font-medium">
            {info.row.original.label}
          </div>
        ),
      },
      ...items.map((item, index): LegacyColumnDef<MatrixRow> => ({
        id: `target-${item.key}`,
        header: () => (
          <div className="border-b border-l px-2 py-1.5">
            <div className="max-w-[170px] truncate text-[11px] font-semibold">
              {item.label}
            </div>
            <div className="max-w-[170px] truncate text-[10px] text-muted-foreground">
              {item.sublabel}
            </div>
          </div>
        ),
        cell: (info) => (
          <Cell
            cell={info.row.original.cells[index]}
            best={isBestCell(info.row.original, index)}
          />
        ),
      })),
    ],
    [items],
  );

  const table = useLegacyTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="min-w-0 overflow-hidden rounded-lg border">
      <div className="max-h-[70dvh] min-w-0 overflow-auto">
        <table className="w-full min-w-[760px] border-collapse">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="bg-muted/40">
                {headerGroup.headers.map((header, index) => (
                  <th
                    key={header.id}
                    className={cn(
                      "text-left align-top",
                      index === 0 &&
                        "sticky left-0 z-20 min-w-[150px] border-b bg-muted/60 px-2 py-1.5 text-[11px]",
                    )}
                    style={{ width: index === 0 ? 150 : undefined }}
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                className={cn(
                  row.original.kind === "dimension" && "bg-muted/20",
                  row.original.kind === "metric" && "align-top",
                )}
              >
                {row.getVisibleCells().map((cell, index) => (
                  <td
                    key={cell.id}
                    className={cn(
                      "align-top",
                      index === 0 &&
                        "sticky left-0 z-10 border-b bg-background px-2 py-1.5 text-[11px]",
                    )}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t bg-muted/20 px-3 py-2 text-[10px] text-muted-foreground">
        移动端请在此表格容器内横向滑动；首列“指标”吸顶。绿色标记为该行非缺失最高分。
      </p>
    </div>
  );
}
