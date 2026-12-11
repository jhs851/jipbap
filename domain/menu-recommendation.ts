/**
 * 대화의 새 메뉴 추천 (v3 묶음 바 B3-69, B-2, design-v3 59장, docs/api-v3.md 14.4). 값과 순수 함수만 둔다. DB도 AI도 부르지 않는다.
 *
 * - 추천은 **되묻기**(clarification)로 돌려준다(59.0 조건): 대화가 되는 응답이 되묻기뿐이라, 사용자가 "2번으로"를 보내면 같은 대화로
 *   이어져 레시피 초안이 된다. 되묻기 글은 서버가 이 파일의 틀(59.1)로 짓는다 — AI가 지은 글을 그대로 보이지 않는다.
 * - 고른 메뉴의 끼니: 다음 턴에 서버가 앞 턴의 되묻기 글(서버가 지은 글)에서 추천 목록을 다시 읽어(parseRecommendedMenus) 초안의
 *   끼니로 넘긴다. 앱은 글을 가르지 않는다(45.1). 서버는 자기가 지은 틀만 읽는다.
 * - 이유 줄에는 숫자와 건강 효과·의학 표현을 쓰지 않는다(59.1, 48.5). 걸리면 그 메뉴를 뺀다(reasonProblemOf).
 */
import { normalizeEntityName } from "./assistant-settings-action.ts";
import type { RecipeMeal } from "./recipe.ts";
import { RECIPE_NAME_MAX_LENGTH } from "./recipe-input.ts";

/** 한 번에 보이는 추천 수 (★ 팀 기본값 7). */
export const MENU_RECOMMENDATION_COUNT = 3;

/** AI가 한 번에 낼 수 있는 후보 수. 서버가 걸러 내고 앞에서부터 MENU_RECOMMENDATION_COUNT개를 쓴다 (be 판단). */
export const MENU_CANDIDATE_MAX = 6;

/** 이유 한 줄의 최대 글자 수 (59.1 "50자 안팎", be 판단: 넘으면 그 메뉴를 뺀다). */
export const MENU_REASON_MAX_LENGTH = 80;

export type RecommendedMenu = {
  /** 레시피 이름 꼴 (예: 닭가슴살 카레 + 밥). 초안이 될 때의 이름과 같다. */
  name: string;
  meal: RecipeMeal;
  /** 이유 한 줄. 숫자·의학 표현 없음. */
  reason: string;
};

/** 끼니 낱말 (design-v3 37.0). */
export const MEAL_WORDS: Readonly<Record<RecipeMeal, string>> = {
  lunch_dinner: "점심·저녁",
  lunch: "점심만",
  dinner: "저녁만",
  snack: "간식",
};

const HEAD_SUFFIX = "골라 봤습니다.";
const HEAD_PREFIX = "지금 레시피에 없는 메뉴";
const FOOTER = [
  "만들어 볼 메뉴의 번호나 이름을 말해 주세요. 예: 2번으로",
  '다른 메뉴를 보려면 "다른 걸로"라고 말해 주세요.',
];

/** 추천이 0개일 때의 답 (59.3). 되묻기가 아니라 답이다(고를 것이 없어 대화가 시작되지 않는다). */
export const NO_MENU_RECOMMENDATION_TEXT =
  "지금 조건에 맞는 새 메뉴를 찾지 못했습니다. 싫어하는 재료 문장을 줄이거나 끼니를 정해 다시 말해 주세요. 예: 저녁 메뉴 추천해 줘";

/**
 * 이유 줄에 쓰지 않는 표현 (59.1 "이유 줄에 쓰지 않는 것", 48.5). 건강 효과·의학 표현과 몸 정보를 근거로 한 말.
 * 들어 있으면 그 메뉴를 뺀다. 낱말 일부로 본다(예: "다이어트에").
 */
export const MENU_REASON_BANNED_WORDS = [
  "다이어트",
  "살이 빠",
  "살 빠",
  "살을 빼",
  "체중",
  "몸무게",
  "혈당",
  "혈압",
  "당뇨",
  "콜레스테롤",
  "면역",
  "질환",
  "질병",
  "치료",
  "예방",
  "효과",
  "효능",
  "건강에 좋",
  "건강한",
  "해독",
  "디톡스",
  "칼로리",
  "kcal",
  "좋아하시는",
] as const;

/** 이유 줄의 문제. 없으면 null. */
export function reasonProblemOf(
  reason: string,
): "empty" | "too_long" | "has_number" | "banned_word" | null {
  const text = reason.trim();
  if (text === "") return "empty";
  if ([...text].length > MENU_REASON_MAX_LENGTH) return "too_long";
  // 숫자: 아라비아 숫자(전각 포함). 추천 메뉴는 아직 레시피가 아니라 서버가 계산한 숫자가 없다 (B3-69 2번, 59.1)
  if (/[0-9０-９]/.test(text)) return "has_number";
  const lowered = text.toLowerCase();
  if (MENU_REASON_BANNED_WORDS.some((word) => lowered.includes(word))) {
    return "banned_word";
  }
  return null;
}

/** 메뉴 이름을 한 줄로: 앞뒤 공백을 떼고 줄 바꿈·연속 공백을 공백 하나로. 비었거나 40자를 넘으면 null. */
export function menuNameOf(name: string): string | null {
  const text = name.replace(/\s+/g, " ").trim();
  if (text === "" || [...text].length > RECIPE_NAME_MAX_LENGTH) return null;
  return text;
}

/** 이유를 한 줄로 (줄 바꿈을 공백으로). */
export function menuReasonOf(reason: string): string {
  return reason.replace(/\s+/g, " ").trim();
}

/** 추천 되묻기 글 (59.1 틀). menus는 1~3개. */
export function formatMenuRecommendation(
  menus: readonly RecommendedMenu[],
): string {
  if (menus.length === 0) throw new Error("추천이 없으면 답으로 보낸다");
  const head =
    menus.length >= MENU_RECOMMENDATION_COUNT
      ? `${HEAD_PREFIX} ${menus.length}개를 ${HEAD_SUFFIX}`
      : `${HEAD_PREFIX} ${menus.length}개를 ${HEAD_SUFFIX} 조건에 맞는 메뉴가 더 없었습니다.`;
  const blocks = menus.map(
    (menu, index) =>
      `${index + 1}. ${menu.name} (${MEAL_WORDS[menu.meal]})\n${menu.reason}`,
  );
  return [head, ...blocks, FOOTER.join("\n")].join("\n\n");
}

const MEAL_BY_WORD = new Map<string, RecipeMeal>(
  (Object.entries(MEAL_WORDS) as [RecipeMeal, string][]).map(([meal, word]) => [
    word,
    meal,
  ]),
);

const MENU_LINE = /^(\d+)\. (.+) \((점심·저녁|점심만|저녁만|간식)\)$/;

/**
 * 서버가 지은 추천 글에서 추천 목록을 다시 읽는다 (다음 턴의 끼니·"다른 걸로"에 쓴다). 추천 글이 아니면 빈 목록.
 * 이 틀(formatMenuRecommendation)로 지은 글만 읽는다.
 */
export function parseRecommendedMenus(
  text: string,
): { name: string; meal: RecipeMeal }[] {
  if (!text.startsWith(HEAD_PREFIX) || !text.includes(FOOTER[0] ?? "")) {
    return [];
  }
  return text.split("\n").flatMap((line) => {
    const matched = MENU_LINE.exec(line);
    const name = matched?.[2];
    const meal = MEAL_BY_WORD.get(matched?.[3] ?? "");
    return name === undefined || meal === undefined ? [] : [{ name, meal }];
  });
}

/** 이름이 같은가 (공백·대소문자 무시, 대화의 이름 찾기와 같다). */
export function sameMenuName(a: string, b: string): boolean {
  return normalizeEntityName(a) === normalizeEntityName(b);
}
