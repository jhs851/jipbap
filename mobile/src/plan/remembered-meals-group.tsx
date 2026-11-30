import { useRef } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  StyleSheet,
  View,
} from "react-native";
import type { RememberedMeal } from "../../../domain/remembered-meal.ts";
import { space } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";
import { RememberedMealRow } from "./remembered-meal-row";
import { useRememberedMeals } from "./remembered-meals-requests";
import {
  REMEMBERED_FOOTER,
  REMEMBERED_HEADER,
  REMEMBERED_LOAD_FAILED,
} from "./remembered-messages";
import { rememberedKey, useForgetRemembered } from "./use-forget-remembered";
import { useWeekPlan } from "./use-week-plan";

type RememberedMealsGroupProps = {
  weekStart: string;
  /** 식단 화면의 저장이 진행 중 (한 번에 하나, 2.7) */
  busy: boolean;
  /** 칸을 모두 지운 뒤 VoiceOver 포커스를 받을 새로 짜기 버튼 (17.3) */
  regenerateRef: { current: HostInstance | null };
};

/**
 * 식단 없는 다음 주의 기억해 둔 일정 (docs/design-v2.md 17.1~17.4). 새로 짜기 버튼 아래 24에 묶음 하나.
 * 머리말 **기억해 둔 일정**, 칸은 날짜·끼니 순(서버 순서), 꼬리말. 없으면 아무것도 그리지 않는다.
 * 읽는 동안에도 아무것도 그리지 않는다(뼈대 없음). 읽지 못하면 그 자리에 실패 알림 줄과 다시 시도.
 */
export function RememberedMealsGroup({
  weekStart,
  busy,
  regenerateRef,
}: RememberedMealsGroupProps) {
  // 그 주 식단을 다시 읽으면 함께 다시 읽는다 (당겨서 새로 고침·다시 나타남, 17.4)
  const planReadAt = useWeekPlan(weekStart).dataUpdatedAt;
  const query = useRememberedMeals(weekStart, planReadAt, true);
  const rowRefs = useRef(new Map<string, HostInstance>());
  const meals = query.data ?? [];

  function focusAfter(forgotten: RememberedMeal) {
    const index = meals.findIndex(
      (meal) => rememberedKey(meal) === rememberedKey(forgotten),
    );
    const next = meals[index + 1] ?? meals[index - 1];
    const target =
      next === undefined
        ? regenerateRef.current
        : (rowRefs.current.get(rememberedKey(next)) ?? null);
    if (target !== null) {
      AccessibilityInfo.sendAccessibilityEvent(target, "focus");
    }
  }

  const forget = useForgetRemembered(weekStart, focusAfter);

  if (query.isError && query.data === undefined) {
    return (
      <View style={styles.failure}>
        <NoticeLine
          kind="failure"
          text={REMEMBERED_LOAD_FAILED}
          action={{ label: "다시 시도", onPress: () => query.refetch() }}
        />
      </View>
    );
  }
  if (meals.length === 0) return null;

  return (
    <View style={styles.group} testID="remembered-meals">
      <FormGroup header={REMEMBERED_HEADER} footer={REMEMBERED_FOOTER}>
        {meals.map((meal) => {
          const key = rememberedKey(meal);
          return (
            <RememberedMealRow
              key={key}
              meal={meal}
              forgetting={forget.forgettingKey === key}
              disabled={busy || forget.forgettingKey !== null}
              failure={forget.failureOf(meal)}
              onForget={() => forget.forget(meal)}
              rowRef={(node) => {
                if (node === null) rowRefs.current.delete(key);
                else rowRefs.current.set(key, node);
              }}
            />
          );
        })}
      </FormGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  // 빈 화면의 좌우 16 안에 놓이므로 밖으로 내어 화면 좌우 16의 묶음이 되게 한다. 버튼과 사이는 FormGroup의 24 (17.1)
  group: {
    alignSelf: "stretch",
    marginHorizontal: -space.md,
    marginTop: -space.xs,
  },
  failure: { alignSelf: "stretch", marginTop: space.lg - space.xs },
});
