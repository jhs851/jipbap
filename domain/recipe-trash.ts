/**
 * 레시피 숨기기(화면 낱말 "삭제")와 휴지통 (v3 C-4, B3-21·B3-22). 값과 타입만 둔다. DB도 Next.js도 import하지 않는다.
 *
 * - 숨긴 레시피는 레시피 목록, 새로 짜기, 교체 후보, 외식·스킵 해제 채우기, 일요일 초안에서 빠진다.
 *   이미 식단에 들어간 칸과 평가는 그대로 남는다 (SPEC 3장 "레시피 수정·비활성화"와 같은 원칙).
 * - 숨김은 활성 여부와 따로다. 되살리면 숨기기 전의 활성·비활성 그대로 목록에 돌아온다 (B3-21 3번).
 * - 같은 이름 (B3-21 5번, be 결정): 거절하지 않는다. 휴지통에 같은 이름이 있어도 새 레시피를 만들 수 있고,
 *   목록에 같은 이름이 있어도 되살릴 수 있다 (둘 다 남는다). v1부터 같은 끼니에 같은 이름도 저장되므로 같은 규칙이다.
 */
import type { MainProtein, Slot } from "./recipe.ts";

/**
 * 숨기기·되살리기(setRecipeHidden)의 결과.
 * - ok: 바뀐 뒤의 값. 이미 그 상태였어도(이미 숨긴 레시피를 또 숨김, 숨기지 않은 레시피를 되살림) ok이고 아무것도 바뀌지 않는다 (7번).
 *   이미 숨긴 레시피를 또 숨기면 숨긴 시각도 처음 그대로다.
 * - invalid_input: hidden이 참/거짓이 아니다
 * - not_found: 그런 레시피가 없다 (다른 사람의 레시피 번호 포함)
 */
export type SetRecipeHiddenResult =
  | { ok: true; hidden: boolean }
  | { ok: false; reason: "invalid_input" | "not_found" };

/** 휴지통의 레시피 한 줄 (화면 명세(v3) 36.4). */
export type RecipeTrashItem = {
  id: number;
  name: string;
  /** 쓰일 끼니 (B3-23과 같은 모양: ["lunch"], ["dinner"], ["lunch", "dinner"], ["snack"]). 화면의 `점심·저녁` 등 끼니 글자에 쓴다. */
  meals: readonly Slot[];
  /** 간식이면 null. */
  mainProtein: MainProtein | null;
  /** 숨기기 전의 활성 여부. 되살리면 이 값 그대로 목록에 돌아온다. */
  isActive: boolean;
  /**
   * 두 끼 레시피인가 (v3 B3-25, 목록의 RecipeListItem.twoMeals와 같은 값). 휴지통 칸의 두 끼 알약에 쓴다.
   * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다 (옛 빌드는 읽지 않는다).
   */
  twoMeals?: boolean;
  /** 분량 빈 줄이 있는 레시피인가 (v3 묶음 바 B3-72 8번, 58.7-1 휴지통 칸 알약). 있을 때만 true로 온다. */
  hasBlankAmount?: boolean;
  /** 숨긴 시각 (ISO 8601, UTC). 앱이 한국 날짜로 바꿔 `12.2(수) 삭제`로 보인다. */
  hiddenAt: string;
  /**
   * 완전 삭제할 수 있는가 (B3-22 2번). 어느 주(과거·이번·미래)의 식단 칸이나 평가가 이 레시피를 가리키면 false다
   * ("쓰인 적 있는 레시피", 화면 명세(v3) 36.4의 3번 줄).
   */
  canPurge: boolean;
};

export type RecipeTrashView = {
  /** 숨긴 시각이 늦은 것부터. 같으면 id가 큰 것부터. 비어 있을 수 있다. */
  recipes: readonly RecipeTrashItem[];
};

/**
 * 완전 삭제(purgeRecipe)의 결과 (B3-22).
 * - ok: 레시피와 그 재료 줄이 지워졌다. 재료 자체, 재료의 쿠팡 상품 저장·상시 재고는 남는다 (1번).
 * - not_found: 그런 레시피가 없다 (이미 지웠거나 다른 사람의 번호)
 * - not_in_trash: 휴지통에 없는 레시피다. 숨긴 뒤에만 완전 삭제한다 (3번)
 * - recipe_in_use: 쓰인 적 있는 레시피다 (식단 칸·평가가 가리킴). 아무것도 지우지 않는다 (2번)
 */
export type PurgeRecipeResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "not_in_trash" | "recipe_in_use" };
