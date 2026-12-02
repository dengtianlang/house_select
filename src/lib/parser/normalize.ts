/**
 * 文本归一化：全角→半角、去零宽字符、统一空白与常见面积/价格单位写法。
 * 纯函数，零网络、零环境变量。
 */

const ZERO_WIDTH = /[\u200B-\u200D\uFEFF]/g;

/** 全角 ASCII（U+FF01–U+FF5E）与全角空格转半角。 */
export function toHalfWidth(text: string): string {
  return text.replace(/[！-～　]/g, (char) => {
    if (char === "　") return " ";
    const code = char.charCodeAt(0) - 0xfee0;
    return String.fromCharCode(code);
  });
}

/** 统一面积单位与“万/w”写法，保留原有数字。 */
export function normalizeUnits(text: string): string {
  return text
    .replace(/\u000b/g, "\n")
    .replace(/\r\n?/g, "\n")
    .replace(/平方米|平米/g, "㎡")
    .replace(/([0-9]+(?:\.[0-9]+)?)\s*[wW]\s*\/\s*(?:㎡|平)/g, "$1万/㎡")
    .replace(
      /(均价|单价|每平)(\s*(?:约为?|约)?\s*[0-9]+(?:\.[0-9]+)?)\s*[wW](?![A-Za-z0-9])/g,
      "$1$2万",
    )
    .replace(/\s*\/\s*㎡/g, "/㎡")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/[ \t ]+/g, " ");
}

export function normalizeText(rawText: string): string {
  const halfWidth = toHalfWidth(rawText);
  const withoutZeroWidth = halfWidth.replace(ZERO_WIDTH, "");
  const unified = normalizeUnits(withoutZeroWidth);
  return unified.trim();
}
