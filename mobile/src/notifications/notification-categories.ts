/**
 * 알림 버튼 묶음 (iOS 알림 카테고리). 평가 요청 알림(N4·N5)의 **또 먹을래**, **별로** (docs/design-v2.md 11.2).
 *
 * 버튼을 누르면 **앱이 열리며** 그 칸을 저장한다(11.2의 나 방식, `opensAppToForeground`).
 * 앱을 열지 않고 저장하는 가 방식은 iOS에서 앱이 꺼진 채 버튼에 반응해 코드를 돌리는 방법이 문서에 없어(stack-v2 F.4) 쓰지 않는다.
 * 앱이 뜰 때 한 번 등록한다 (notification-boot.tsx).
 */
import type { MealRating } from "../../../domain/meal-rating.ts";
import type { NotificationsModule } from "./notifications-module";

export const RATING_CATEGORY = "rating";

/** 버튼의 식별자 = 저장할 평가 값 */
export const RATING_ACTIONS: { identifier: MealRating; buttonTitle: string }[] =
  [
    { identifier: "again", buttonTitle: "또 먹을래" },
    { identifier: "meh", buttonTitle: "별로" },
  ];

export function ratingOfAction(actionIdentifier: string): MealRating | null {
  const action = RATING_ACTIONS.find(
    (candidate) => candidate.identifier === actionIdentifier,
  );
  return action === undefined ? null : action.identifier;
}

export async function registerNotificationCategories(
  module: NotificationsModule,
): Promise<void> {
  try {
    await module.setNotificationCategoryAsync(
      RATING_CATEGORY,
      RATING_ACTIONS.map((action) => ({
        identifier: action.identifier,
        buttonTitle: action.buttonTitle,
        options: { opensAppToForeground: true },
      })),
    );
  } catch {
    // 버튼이 없어도 알림을 누르면 그 칸으로 간다
  }
}
