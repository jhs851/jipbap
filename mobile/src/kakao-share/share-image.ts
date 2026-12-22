import type { MealView } from "../../../domain/week-plan-view.ts";

/** 카드 그림·버튼이 가리키는 운영 웹 (design-v3 62.4·62.5). 카카오 콘솔에 등록하는 Web 도메인과 같다 */
export const SHARE_WEB_URL = "https://jipbap.vercel.app/";

/** 그림의 픽셀 크기 (62.4). 그림을 바꾸면 이 값과 파일 이름의 -v2를 함께 바꾼다 */
export const SHARE_IMAGE_SIZE = { width: 800, height: 400 } as const;

/** 조리 종류별 그림 7장 (62.4) */
export type ShareImageName =
  | "salad"
  | "rice"
  | "noodle"
  | "stew"
  | "stirfry"
  | "grill"
  | "default";

/** 0순위: 이 낱말이 든 조각은 통째로 맞지 않는 조각이다 (62.4 우선순위 표) */
const EXCLUDED_WORDS = ["탕수육", "수육", "보쌈"];

/** 1~8순위. 위가 먼저다. 낱말은 공백을 지운 모양 (62.4 우선순위 표) */
const RANKS: readonly (readonly [ShareImageName, readonly string[]])[] = [
  ["salad", ["샐러드", "포케", "샐러디", "샐러드볼"]],
  [
    "rice",
    [
      "볶음밥",
      "덮밥",
      "비빔밥",
      "김밥",
      "주먹밥",
      "컵밥",
      "솥밥",
      "짜장밥",
      "짬뽕밥",
      "카레라이스",
      "오므라이스",
      "라이스",
      "리조또",
      "필라프",
    ],
  ],
  [
    "noodle",
    [
      "국수",
      "라면",
      "라멘",
      "우동",
      "소바",
      "냉면",
      "쫄면",
      "짬뽕",
      "짜장",
      "파스타",
      "스파게티",
      "누들",
      "면",
      "pasta",
      "noodle",
    ],
  ],
  [
    "stew",
    ["찌개", "전골", "탕", "국", "찜", "스튜", "수프", "스프", "샤브샤브"],
  ],
  ["stirfry", ["볶음", "제육", "불고기", "조림", "잡채"]],
  ["grill", ["구이", "스테이크", "바비큐", "숯불", "직화", "그릴", "갈비"]],
  ["rice", ["밥"]],
  [
    "grill",
    [
      "등심",
      "꽃등심",
      "안심",
      "채끝",
      "갈비살",
      "살치살",
      "부채살",
      "차돌박이",
      "업진살",
      "토시살",
      "치마살",
      "우설",
      "삼겹살",
      "오겹살",
      "목살",
      "항정살",
      "가브리살",
      "갈매기살",
    ],
  ],
];

/** 곁들인 밥: 조각 전체가 이것과 같으면 건너뛴다 (62.4) */
const SIDE_RICE = new Set([
  "밥",
  "현미밥",
  "흰밥",
  "쌀밥",
  "잡곡밥",
  "공깃밥",
  "공기밥",
  "즉석밥",
  "햇반",
]);

function imageUrlOf(name: ShareImageName): string {
  return `${SHARE_WEB_URL}share/kakao-feed-${name}-v2.png`;
}

function imageOfPiece(piece: string): ShareImageName | null {
  if (EXCLUDED_WORDS.some((word) => piece.includes(word))) return null;
  for (const [image, words] of RANKS) {
    if (words.some((word) => piece.includes(word))) return image;
  }
  return null;
}

/**
 * 메뉴 이름 → 그림 (62.4 고르는 순서 2~6).
 * 공백을 모두 지우고 영문을 소문자로 바꾼 뒤 `+`로 조각을 나눈다. 곁들인 밥 조각은 건너뛰고,
 * 앞 조각부터 우선순위 표를 대어 처음 맞는 그림으로 끝낸다. 어느 조각도 맞지 않으면 default.
 */
export function shareImageNameOf(menuName: string): ShareImageName {
  const pieces = menuName
    .replace(/\s/gu, "")
    .toLowerCase()
    .split("+")
    .filter((piece) => piece !== "" && !SIDE_RICE.has(piece));
  for (const piece of pieces) {
    const image = imageOfPiece(piece);
    if (image !== null) return image;
  }
  return "default";
}

/**
 * 그 끼니 칸의 카드 그림 주소 (62.4). 레시피 칸(처음 끼니·남은 끼니·휴지통 레시피 포함)은 메뉴 이름으로 고른다.
 * 외식·스킵·치팅은 기본 그림. 주 단백질은 쓰지 않는다 (62.3).
 */
export function shareImageUrlOf(meal: MealView): string {
  if (meal.kind !== "recipe") return imageUrlOf("default");
  return imageUrlOf(shareImageNameOf(meal.recipe.name));
}
