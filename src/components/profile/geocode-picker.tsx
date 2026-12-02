"use client";

import { useId, useState } from "react";
import { Loader2, MapPin, Search } from "lucide-react";
import { api, ApiClientError } from "@/client/api";
import type { GeocodeResult } from "@/client/types";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface GeocodePickerProps {
  /** 选中候选后回填名称与 GCJ-02 坐标。 */
  onSelect: (result: GeocodeResult) => void;
  /** 可选的输入框 id 前缀，避免同一页面多个工作地重复 id。 */
  idPrefix?: string;
}

/**
 * 地址关键词地理编码候选。
 * 无 Key 或上游失败时仅展示提示，不清空工作地现有名称/坐标输入。
 */
export function GeocodePicker({ onSelect, idPrefix }: GeocodePickerProps) {
  const generatedId = useId();
  const inputId = `${idPrefix ?? generatedId}-geocode-input`;
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSearch() {
    const keyword = query.trim();
    if (keyword.length < 2) {
      setError("请输入至少 2 个字符的关键词");
      setWarning(null);
      setResults([]);
      return;
    }

    setLoading(true);
    setError(null);
    setWarning(null);
    setResults([]);
    try {
      const response = await api.geocode(keyword);
      setResults(response.results);
      setWarning(response.warning);
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "地理编码暂不可用，可继续手动填写",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <Label htmlFor={inputId}>地址关键词（地理编码定位）</Label>
        <div className="flex min-w-0 gap-2">
          <Input
            id={inputId}
            value={query}
            placeholder="如：望京 SOHO、国贸 CBD"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void handleSearch();
              }
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => void handleSearch()}
            disabled={loading}
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Search className="size-4" />
            )}
            搜索
          </Button>
        </div>
      </div>

      {error ? (
        <p className="text-[11px] text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {warning ? (
        <Alert variant="warning">
          <AlertDescription>{warning}</AlertDescription>
        </Alert>
      ) : null}

      {results.length > 0 ? (
        <div className="space-y-1" aria-label="地理编码候选">
          {results.map((result, index) => (
            <button
              key={`${result.lng}-${result.lat}-${index}`}
              type="button"
              className="flex w-full min-w-0 items-start gap-2 rounded-md border px-2.5 py-2 text-left text-xs hover:border-primary/60 hover:bg-accent"
              onClick={() => onSelect(result)}
            >
              <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block truncate font-medium">{result.name}</span>
                <span className="block truncate text-[10px] text-muted-foreground">
                  {result.address}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
