"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiClientError } from "@/client/api";
import type {
  ParseCommitResponse,
  ParsePreviewResponse,
  ParserStatusResponse,
  ParsedCommunityFields,
} from "@/client/types";
import type { PlateSummary } from "@/lib/scoring/types";

export interface PasteParserOptions {
  defaultPlateId?: string;
  onCommitted?: (
    result: ParseCommitResponse,
    preview: ParsePreviewResponse,
  ) => void;
}

export interface PasteParserState {
  status: ParserStatusResponse | null;
  statusLoading: boolean;
  statusError: string | null;
  plates: PlateSummary[];
  rawText: string;
  useLlm: boolean;
  plateId: string;
  nameInput: string;
  preview: ParsePreviewResponse | null;
  parsing: boolean;
  previewError: string | null;
  selected: Record<string, boolean>;
  edits: Record<string, unknown>;
  diffOpen: boolean;
  committing: boolean;
  commitError: string | null;
  commitResult: ParseCommitResponse | null;
  commitNotice: string | null;
  effectiveName: string;
  effectivePlateId: string;
  llmDisabled: boolean;
  missingRequired: string[];
  manualAvgPriceInput: string;
  selectedCount: number;
  setRawText: (text: string) => void;
  setUseLlm: (value: boolean) => void;
  setPlateId: (plateId: string) => void;
  setNameInput: (name: string) => void;
  setManualAvgPriceInput: (value: string) => void;
  setDiffOpen: (open: boolean) => void;
  parse: () => Promise<void>;
  toggleField: (field: string, checked: boolean) => void;
  editField: (field: string, value: unknown) => void;
  fieldValue: (field: string) => unknown;
  commit: () => Promise<void>;
  reset: () => void;
}

function messageOf(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error && error.message.trim() !== "") return error.message;
  return fallback;
}

function setPath(
  fields: ParsedCommunityFields,
  path: string,
  value: unknown,
): void {
  const [head, ...rest] = path.split(".");
  if (rest.length === 0) {
    (fields as Record<string, unknown>)[head!] = value;
    return;
  }
  const record = fields as Record<string, Record<string, unknown>>;
  const nested = record[head!] ?? {};
  record[head!] = nested;
  nested[rest.join(".")] = value;
}

export function usePasteParser(options: PasteParserOptions = {}): PasteParserState {
  const { defaultPlateId, onCommitted } = options;
  const [status, setStatus] = useState<ParserStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [plates, setPlates] = useState<PlateSummary[]>([]);
  const [rawText, setRawTextState] = useState("");
  const [useLlm, setUseLlmState] = useState(false);
  const [plateId, setPlateIdState] = useState(defaultPlateId ?? "");
  const [nameInput, setNameInput] = useState("");
  const [preview, setPreview] = useState<ParsePreviewResponse | null>(null);
  const [parsing, setParsing] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [edits, setEdits] = useState<Record<string, unknown>>({});
  const [manualAvgPriceInput, setManualAvgPriceInput] = useState("");
  const [diffOpen, setDiffOpen] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [commitResult, setCommitResult] = useState<ParseCommitResponse | null>(null);
  const [commitNotice, setCommitNotice] = useState<string | null>(null);

  const lastKeyRef = useRef("");
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    setStatusLoading(true);
    Promise.allSettled([
      api.getParserStatus(controller.signal),
      api.getPlates(controller.signal),
    ]).then(([statusResult, platesResult]) => {
      if (controller.signal.aborted) return;
      if (statusResult.status === "fulfilled") {
        setStatus(statusResult.value);
        setStatusError(null);
        if (!statusResult.value.llmConfigured) setUseLlmState(false);
      } else {
        setStatusError(messageOf(statusResult.reason, "解析能力状态加载失败"));
      }
      if (platesResult.status === "fulfilled") {
        setPlates(platesResult.value.plates);
      }
    }).finally(() => {
      if (!controller.signal.aborted) setStatusLoading(false);
    });
    return () => controller.abort();
  }, []);

  const requestPreview = useCallback(
    async (overrides?: { plateId?: string; name?: string }) => {
      const targetPlate = overrides?.plateId ?? plateId;
      const targetName = (overrides?.name ?? nameInput).trim();
      if (rawText.trim().length === 0) return;

      const seq = ++requestSeqRef.current;
      setParsing(true);
      setPreviewError(null);
      setCommitError(null);
      try {
        const response = await api.previewParse({
          rawText,
          mode: useLlm ? "llm" : "regex",
          ...(targetPlate ? { plateIdHint: targetPlate } : {}),
          ...(targetName ? { nameOverride: targetName } : {}),
        });
        if (seq !== requestSeqRef.current) return;

        setPreview(response);
        const nextSelected: Record<string, boolean> = {};
        for (const item of response.diffFields) {
          nextSelected[item.field] =
            item.status === "unchanged" ? false : item.defaultChecked;
        }
        setSelected(nextSelected);
        setDiffOpen(true);

        const nextPlate = targetPlate || response.resolvedPlate?.id || "";
        if (!targetPlate && response.resolvedPlate !== null) {
          setPlateIdState(nextPlate);
        }
        lastKeyRef.current = `${nextPlate}|${targetName}`;
      } catch (error) {
        if (seq !== requestSeqRef.current) return;
        setPreviewError(messageOf(error, "解析预览失败"));
      } finally {
        if (seq === requestSeqRef.current) setParsing(false);
      }
    },
    [rawText, useLlm, plateId, nameInput],
  );

  // 小区名称或目标板块变化后自动重跑预览，并保留本地编辑。
  useEffect(() => {
    if (preview === null) return;
    const key = `${plateId}|${nameInput.trim()}`;
    if (key === lastKeyRef.current) return;
    const timer = window.setTimeout(() => {
      lastKeyRef.current = key;
      void requestPreview({ plateId, name: nameInput });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [plateId, nameInput, preview, requestPreview]);

  const setRawText = useCallback((text: string) => {
    setRawTextState(text);
    setPreview(null);
    setSelected({});
    setEdits({});
    setManualAvgPriceInput("");
    setDiffOpen(false);
    setPreviewError(null);
    setCommitError(null);
    setCommitResult(null);
    setCommitNotice(null);
    lastKeyRef.current = "";
  }, []);

  const setPlateId = useCallback((value: string) => {
    setPlateIdState(value);
  }, []);

  const setUseLlm = useCallback(
    (value: boolean) => {
      if (status !== null && !status.llmConfigured) {
        setUseLlmState(false);
        return;
      }
      setUseLlmState(value);
    },
    [status],
  );

  const toggleField = useCallback((field: string, checked: boolean) => {
    setSelected((previous) => ({ ...previous, [field]: checked }));
  }, []);

  const editField = useCallback((field: string, value: unknown) => {
    setEdits((previous) => ({ ...previous, [field]: value }));
  }, []);

  const fieldValue = useCallback(
    (field: string): unknown => {
      if (Object.prototype.hasOwnProperty.call(edits, field)) {
        return edits[field];
      }
      return preview?.diffFields.find((item) => item.field === field)?.newValue;
    },
    [edits, preview],
  );

  const effectiveName = nameInput.trim() || preview?.parsed.name || "";
  const effectivePlateId = plateId || preview?.resolvedPlate?.id || "";
  const llmDisabled = status !== null && !status.llmConfigured;
  const trimmedManualPrice = manualAvgPriceInput.trim();
  const validManualAvgPrice =
    /^\d+$/.test(trimmedManualPrice) && Number(trimmedManualPrice) > 0
      ? Number(trimmedManualPrice)
      : undefined;
  const priceItem = preview?.diffFields.find(
    (item) => item.field === "avgPriceSqm",
  );
  const needsManualAvgPrice =
    preview !== null && preview.targetMode === "create" && priceItem === undefined;

  const missingRequired: string[] = [];
  if (preview !== null) {
    if (preview.targetMode === "create") {
      if (effectiveName.length === 0) missingRequired.push("小区名称");
      if (effectivePlateId.length === 0) missingRequired.push("目标板块");
      if (priceItem !== undefined) {
        const editedPrice = fieldValue("avgPriceSqm");
        const validEditedPrice =
          typeof editedPrice === "number" &&
          Number.isInteger(editedPrice) &&
          editedPrice > 0;
        if (selected["avgPriceSqm"] !== true || !validEditedPrice) {
          missingRequired.push("小区均价");
        }
      } else if (validManualAvgPrice === undefined) {
        missingRequired.push("小区均价");
      }
    }
  }

  const selectedCount =
    preview === null
      ? 0
      : preview.diffFields.filter((item) => selected[item.field] === true).length +
        (needsManualAvgPrice && validManualAvgPrice !== undefined ? 1 : 0);

  const commit = useCallback(async () => {
    if (preview === null) return;
    if (missingRequired.length > 0 && preview.targetMode === "create") {
      setCommitError(`请先补充必填项：${missingRequired.join("、")}`);
      return;
    }
    if (effectivePlateId.length === 0) {
      setCommitError("请选择目标板块后再提交");
      return;
    }

    const fields: ParsedCommunityFields = JSON.parse(
      JSON.stringify(preview.parsed),
    ) as ParsedCommunityFields;
    const selectedFields = preview.diffFields
      .filter((item) => selected[item.field] === true)
      .map((item) => item.field) as import("@/client/types").ParseCommitRequest["selectedFields"];

    const numericPositiveKeys = new Set([
      "avgPriceSqm",
      "builtYear",
      "qualityScores.plotRatio",
      "qualityScores.parkingRatio",
      "qualityScores.propertyFee",
    ]);

    for (const item of preview.diffFields) {
      if (selected[item.field] !== true) continue;
      const value = Object.prototype.hasOwnProperty.call(edits, item.field)
        ? edits[item.field]
        : item.newValue;
      if (numericPositiveKeys.has(item.field)) {
        if (
          typeof value !== "number" ||
          !Number.isFinite(value) ||
          value <= 0
        ) {
          setCommitError(`请为「${item.label}」输入有效的正数，或取消勾选该字段`);
          return;
        }
      }
      if (item.field === "nearestMetro") {
        const metro = value as { stationName?: unknown; distanceMeters?: unknown } | undefined;
        if (
          !metro ||
          typeof metro.stationName !== "string" ||
          metro.stationName.trim().length === 0 ||
          typeof metro.distanceMeters !== "number" ||
          !Number.isFinite(metro.distanceMeters) ||
          metro.distanceMeters < 0
        ) {
          setCommitError("请完善最近地铁站名和有效步行距离，或取消勾选该字段");
          return;
        }
      }
      if (value !== undefined) setPath(fields, item.field, value);
    }

    if (needsManualAvgPrice && validManualAvgPrice !== undefined) {
      fields.avgPriceSqm = validManualAvgPrice;
      if (!selectedFields.includes("avgPriceSqm")) {
        selectedFields.push("avgPriceSqm");
      }
    }

    if (preview.targetMode === "update" && selectedFields.length === 0) {
      setCommitError("请至少勾选一个要写入的字段");
      return;
    }

    setCommitting(true);
    setCommitError(null);
    try {
      const result = await api.commitParse({
        targetMode: preview.targetMode,
        ...(preview.matchedCommunity !== null
          ? { targetCommunityId: preview.matchedCommunity.id }
          : {}),
        plateId: effectivePlateId,
        name: effectiveName,
        fields,
        selectedFields: selectedFields as import("@/client/types").ParseCommitRequest["selectedFields"],
      });
      setCommitResult(result);
      setCommitNotice(
        result.targetMode === "create"
          ? "已新建小区并写入本地数据库；未勾选字段保持为空。"
          : "已按勾选字段局部更新小区；既有缓存与看房笔记未改动。",
      );
      onCommitted?.(result, preview);
    } catch (error) {
      setCommitError(messageOf(error, "写入失败，请检查勾选与必填项"));
    } finally {
      setCommitting(false);
    }
  }, [
    preview,
    selected,
    edits,
    effectivePlateId,
    effectiveName,
    missingRequired,
    needsManualAvgPrice,
    validManualAvgPrice,
    onCommitted,
  ]);

  const reset = useCallback(() => {
    setRawTextState("");
    setPreview(null);
    setSelected({});
    setEdits({});
    setManualAvgPriceInput("");
    setDiffOpen(false);
    setPreviewError(null);
    setCommitError(null);
    setCommitResult(null);
    setCommitNotice(null);
    setNameInput("");
    setPlateIdState(defaultPlateId ?? "");
    lastKeyRef.current = "";
    requestSeqRef.current += 1;
  }, [defaultPlateId]);

  return {
    status,
    statusLoading,
    statusError,
    plates,
    rawText,
    useLlm,
    plateId,
    nameInput,
    preview,
    parsing,
    previewError,
    selected,
    edits,
    diffOpen,
    committing,
    commitError,
    commitResult,
    commitNotice,
    effectiveName,
    effectivePlateId,
    llmDisabled,
    missingRequired,
    manualAvgPriceInput,
    selectedCount,
    setRawText,
    setUseLlm,
    setPlateId,
    setNameInput,
    setManualAvgPriceInput,
    setDiffOpen,
    parse: requestPreview,
    toggleField,
    editField,
    fieldValue,
    commit,
    reset,
  };
}
