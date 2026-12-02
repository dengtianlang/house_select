import {
  MINOR_PITFALL_TAGS,
  SCHOOL_RISK_TAGS,
  VETO_TAGS,
} from "../scoring/constants";

type Tag = string;

interface TagRule {
  tag: Tag;
  pattern: RegExp;
}

interface TagExtraction {
  tags: string[];
  evidence: Record<string, string>;
}

const ALL_PITFALL_TAGS: readonly string[] = [
  ...VETO_TAGS,
  ...MINOR_PITFALL_TAGS,
];

const ALL_SCHOOL_RISK_TAGS: readonly string[] = Object.values(SCHOOL_RISK_TAGS);

/** “有电梯/纯板楼/人车分流/不临街/远离高架”等正向或否定语境不应误触发硬伤。 */
const NEGATIVE_WINDOW = /(?:非|不是|不算|无|没有|避免|远离|不临|不靠|未)/;

const PITFALL_RULES: TagRule[] = [
  { tag: "无电梯", pattern: /无电梯|没有电梯|未装电梯/ },
  { tag: "塔楼", pattern: /塔楼/ },
  { tag: "回迁房", pattern: /回迁房|回迁安置/ },
  { tag: "临高架", pattern: /临高架|紧邻高架|靠近高架|高架旁|高架噪音/ },
  { tag: "临铁路", pattern: /临铁路|紧邻铁路|靠近铁路|铁路旁/ },
  { tag: "顶层无电梯", pattern: /顶层无电梯|顶楼无电梯/ },
  { tag: "半地下", pattern: /半地下/ },
  { tag: "临主干道", pattern: /临主干道|紧邻主干道|靠近主干道|临街|主干道旁/ },
  {
    tag: "无明显人车分流",
    pattern: /人车不分流|未人车分流|人车混行|没有实行人车分流|无明显人车分流/,
  },
  { tag: "自采暖成本高", pattern: /自采暖|燃气自采暖/ },
  { tag: "车位紧张", pattern: /车位紧张|停车难|车位不足|车位配比低/ },
  { tag: "物业口碑差", pattern: /物业口碑差|物业差|物业管理差|物业不管/ },
  { tag: "噪音明显", pattern: /噪音明显|噪声明显|噪音大|噪声大/ },
];

const SCHOOL_RISK_RULES: TagRule[] = [
  { tag: SCHOOL_RISK_TAGS.highRisk, pattern: /高滑档|滑档风险高|调剂风险高/ },
  {
    tag: SCHOOL_RISK_TAGS.stableMulti,
    pattern: /稳健多校|多校派位|多校划片|划片多校/,
  },
  { tag: SCHOOL_RISK_TAGS.singleSchool, pattern: /单校确定|单校划片|单校对口/ },
  { tag: SCHOOL_RISK_TAGS.nineYear, pattern: /九年一贯/ },
  {
    tag: SCHOOL_RISK_TAGS.occupied,
    pattern: /六年一学位(?:已)?占用|学位已占用|学位被占用/,
  },
];

function isNegated(text: string, index: number): boolean {
  const window = text.slice(Math.max(0, index - 8), index);
  return NEGATIVE_WINDOW.test(window);
}

/** “顶层无电梯”已单独成标签时，不再重复输出泛化的“无电梯”。 */
function hasStandaloneNoElevator(text: string): boolean {
  const matches = [...text.matchAll(/无电梯/g)];
  return matches.some((match) => {
    const index = match.index ?? 0;
    const left = text.slice(Math.max(0, index - 3), index);
    return !/顶层|顶楼/.test(left);
  });
}

function snippetsFor(tags: string[], snippets: Map<string, string>): string {
  return tags.map((tag) => snippets.get(tag) ?? tag).join("；");
}

/** 从自由文本抽取规范避坑标签（VETO_TAGS ∪ MINOR_PITFALL_TAGS）。 */
export function extractPitfallTags(text: string): TagExtraction {
  const matched = new Map<string, string>();

  for (const rule of PITFALL_RULES) {
    const pattern = new RegExp(rule.pattern.source, "g");
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      if (isNegated(text, match.index)) continue;
      if (!matched.has(rule.tag)) matched.set(rule.tag, match[0]);
      if (match[0].length === 0) pattern.lastIndex += 1;
    }
  }

  if (matched.has("顶层无电梯") && !hasStandaloneNoElevator(text)) {
    matched.delete("无电梯");
  }

  const tags = ALL_PITFALL_TAGS.filter((tag) => matched.has(tag));
  return {
    tags,
    evidence: tags.length > 0 ? { pitfallTags: snippetsFor(tags, matched) } : {},
  };
}

/** 从自由文本抽取规范学区风险标签（SCHOOL_RISK_TAGS）。 */
export function extractSchoolRiskTags(text: string): TagExtraction {
  const matched = new Map<string, string>();

  for (const rule of SCHOOL_RISK_RULES) {
    const pattern = new RegExp(rule.pattern.source, "g");
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      if (!matched.has(rule.tag)) matched.set(rule.tag, match[0]);
      if (match[0].length === 0) pattern.lastIndex += 1;
    }
  }

  const tags = ALL_SCHOOL_RISK_TAGS.filter((tag) => matched.has(tag));
  return {
    tags,
    evidence: tags.length > 0 ? { "schoolCard.riskTags": snippetsFor(tags, matched) } : {},
  };
}

/** LLM 输出的标签先映射回规范词表，非规范值一律丢弃。 */
export function canonicalizePitfallTags(values: readonly string[]): string[] {
  if (values.length === 0) return [];
  const exact = values.filter((value) => ALL_PITFALL_TAGS.includes(value));
  const extracted = extractPitfallTags(values.join("；")).tags;
  return ALL_PITFALL_TAGS.filter(
    (tag) => exact.includes(tag) || extracted.includes(tag),
  );
}

export function canonicalizeSchoolRiskTags(values: readonly string[]): string[] {
  if (values.length === 0) return [];
  const exact = values.filter((value) => ALL_SCHOOL_RISK_TAGS.includes(value));
  const extracted = extractSchoolRiskTags(values.join("；")).tags;
  return ALL_SCHOOL_RISK_TAGS.filter(
    (tag) => exact.includes(tag) || extracted.includes(tag),
  );
}
