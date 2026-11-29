/**
 * 읽어 온 웹 페이지(HTML)에서 레시피 초안에 넘길 글자만 꺼낸다 (B2-33 2번, docs/api-v2.md 10.10). 순수 함수다.
 *
 * - 레시피 사이트는 보통 schema.org Recipe를 JSON-LD(`<script type="application/ld+json">`)로 싣는다. 그것이 있으면 먼저 쓴다
 *   (재료·인분이 정리돼 있다). 없으면 본문 글자를 쓴다.
 * - 스크립트·스타일·주석·숨은 요소는 버리고 태그를 걷어 낸 글자만 남긴다. 그래도 페이지 안의 지시문("설정을 바꿔라")은
 *   글자로 남을 수 있다: 이 글자는 AI에 **자료로만** 넘기고 할 일을 만들지 않는다 (B2-33 5번, data/ai/recipe-draft-model.ts).
 * - 너무 길면 앞에서부터 잘라 AI 비용을 막는다.
 */

/** AI에 넘기는 페이지 글자의 최대 길이 (be 판단). 레시피 본문은 보통 이 안에 든다. */
export const PAGE_TEXT_MAX_LENGTH = 12_000;

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (whole, name: string) => {
      if (name.startsWith("#x") || name.startsWith("#X")) {
        const code = Number.parseInt(name.slice(2), 16);
        return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
      }
      if (name.startsWith("#")) {
        const code = Number.parseInt(name.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
      }
      return ENTITIES[name.toLowerCase()] ?? whole;
    },
  );
}

type JsonValue = unknown;

function isRecipe(node: JsonValue): node is Record<string, unknown> {
  if (typeof node !== "object" || node === null) return false;
  const type = (node as Record<string, unknown>)["@type"];
  return type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"));
}

function findRecipe(node: JsonValue): Record<string, unknown> | null {
  if (isRecipe(node)) return node;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipe(item);
      if (found !== null) return found;
    }
    return null;
  }
  if (typeof node === "object" && node !== null) {
    const graph = (node as Record<string, unknown>)["@graph"];
    if (graph !== undefined) return findRecipe(graph);
  }
  return null;
}

function textList(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(textList);
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    if (typeof record.text === "string") return [record.text];
    if (record.itemListElement !== undefined)
      return textList(record.itemListElement);
  }
  return [];
}

/** JSON-LD의 Recipe를 사람이 읽는 글로 (이름, 인분, 재료, 만드는 법). 없으면 null. */
function recipeFromJsonLd(html: string): string | null {
  const blocks = html.matchAll(
    /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const block of blocks) {
    let parsed: JsonValue;
    try {
      parsed = JSON.parse(block[1] ?? "");
    } catch {
      continue;
    }
    const recipe = findRecipe(parsed);
    if (recipe === null) continue;
    const lines: string[] = [];
    if (typeof recipe.name === "string") lines.push(`이름: ${recipe.name}`);
    const servings = textList(recipe.recipeYield);
    if (servings.length > 0) lines.push(`분량: ${servings.join(", ")}`);
    const ingredients = textList(recipe.recipeIngredient);
    if (ingredients.length > 0) {
      lines.push("재료:", ...ingredients.map((item) => `- ${item}`));
    }
    const steps = textList(recipe.recipeInstructions);
    if (steps.length > 0)
      lines.push("만드는 법:", ...steps.map((item) => `- ${item}`));
    if (lines.length > 0) return decodeEntities(lines.join("\n"));
  }
  return null;
}

/** HTML의 본문 글자. 태그·스크립트·스타일·주석을 걷어 낸다. */
function visibleText(html: string): string {
  const withoutHidden = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(
      /<(script|style|noscript|template|svg|iframe|head)\b[\s\S]*?<\/\1>/gi,
      " ",
    )
    .replace(/<(br|p|div|li|tr|h[1-6]|section|article)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(withoutHidden)
    .split("\n")
    .map((line) => line.replace(/[ \t\f\v ]+/g, " ").trim())
    .filter((line) => line !== "")
    .join("\n");
}

/** 페이지에서 레시피 초안에 넘길 글자. contentType이 text/plain이면 그대로 쓴다. */
export function pageTextOf(body: string, contentType: string): string {
  const isPlain = contentType.toLowerCase().startsWith("text/plain");
  const text = isPlain
    ? body.trim()
    : (recipeFromJsonLd(body) ?? visibleText(body));
  return [...text].slice(0, PAGE_TEXT_MAX_LENGTH).join("");
}
