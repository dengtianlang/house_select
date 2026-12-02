/**
 * 004 纯解析层对外出口。
 * 禁止导入 `@/server/*` 或 `@/lib/db/*`，保持零网络、零环境变量、零数据库依赖。
 */

export * from "./types";
export { normalizeText } from "./normalize";
export { extractPrice } from "./price";
export { extractBasicFields } from "./basic-fields";
export { extractPitfallTags, extractSchoolRiskTags } from "./tags";
export {
  extractSchoolCard,
  extractNearestMetro,
} from "./school-metro";
export { parseRegexText, NO_KEYWORD_WARNING } from "./regex-parser";
export { mergeRegexAndLlm } from "./merge";
export { buildDiffFields } from "./diff-engine";
