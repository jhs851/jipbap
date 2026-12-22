import { MAIN_PROTEINS, type MainProtein } from "../../../domain/recipe.ts";
import type { MealView } from "../../../domain/week-plan-view.ts";

/** 카드 그림·버튼이 가리키는 운영 웹 (design-v3 62.4·62.5). 카카오 콘솔에 등록하는 Web 도메인과 같다 */
export const SHARE_WEB_URL = "https://jipbap.vercel.app/";

/** 그림의 픽셀 크기 (62.4). 그림을 바꾸면 이 값과 파일 이름의 -v1을 함께 바꾼다 */
export const SHARE_IMAGE_SIZE = { width: 800, height: 400 } as const;

type ShareImageName = MainProtein | "default";

function imageUrlOf(name: ShareImageName): string {
  return `${SHARE_WEB_URL}share/kakao-feed-${name}-v1.png`;
}

function isMainProtein(value: unknown): value is MainProtein {
  return (MAIN_PROTEINS as readonly unknown[]).includes(value);
}

/**
 * 그 끼니 칸의 카드 그림 주소 (62.4 대응표).
 * 레시피 칸(처음 끼니·남은 끼니·휴지통 레시피 포함)은 레시피의 주 단백질 그림, 값이 없거나 다섯이 아니면 기본 그림.
 * 외식·스킵·치팅은 기본 그림.
 */
export function shareImageUrlOf(meal: MealView): string {
  if (meal.kind !== "recipe") return imageUrlOf("default");
  const protein = meal.recipe.mainProtein;
  return imageUrlOf(isMainProtein(protein) ? protein : "default");
}
