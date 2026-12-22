import type { MealView, WeekPlanView } from "../../../domain/week-plan-view.ts";
import { shareImageUrlOf } from "./share-image";
import { type ShareSlot, shareMealTimeOf } from "./share-meal-time";
import {
  SHARE_DESCRIPTION,
  SHARE_MEAL_TITLE,
  shareMenuLabelOf,
} from "./share-messages";

/** 카드에 넣을 글과 그림 (design-v3 62.3). 이 밖의 식단 값은 담지 않는다 */
export type ShareCard = {
  title: string;
  description: string;
  imageUrl: string;
};

/** 주 메뉴의 공유 항목 하나 (62.6) */
export type NowMealShare = {
  slot: ShareSlot;
  /** 항목 이름: 오늘 점심 카카오톡 공유 / 오늘 저녁 카카오톡 공유 */
  label: string;
  /** 보낼 카드. 칸은 있는데 보낼 이름이 없으면 null (항목은 보이되 누를 수 없다, 62.2) */
  card: ShareCard | null;
};

function descriptionOf(meal: MealView): string | null {
  if (meal.kind !== "recipe") return SHARE_DESCRIPTION[meal.kind];
  // 메뉴 이름은 자르거나 바꾸지 않는다. 남은 끼니·휴지통이라는 말도 붙이지 않는다 (62.2)
  const name = meal.recipe.name;
  return name.trim() === "" ? null : name;
}

/**
 * 지금 공유할 끼니 (design-v3 62.1·62.2·62.6). 항목을 보이지 않으면 null이다.
 * 보이는 때: 보고 있는 주가 이번 주이고, 그 주에 식단(초안 또는 확정)이 있고, 지금의 한국 날짜가 그 주 안일 때.
 * 앱을 띄운 채 자정이 지나 한국 날짜가 그 주 밖이 되면 보이지 않는다(보던 주를 바꾸지 않는다).
 */
export function nowMealShareOf(
  view: WeekPlanView | undefined,
  now: Date,
): NowMealShare | null {
  if (view === undefined || view.plan === null) return null;
  if (view.period !== "current") return null;
  const { date, slot } = shareMealTimeOf(now);
  const day = view.plan.days.find((candidate) => candidate.date === date);
  if (day === undefined) return null;
  const label = shareMenuLabelOf(slot);
  const meal = day.meals.find((candidate) => candidate.slot === slot);
  const description = meal === undefined ? null : descriptionOf(meal);
  if (meal === undefined || description === null) {
    return { slot, label, card: null };
  }
  return {
    slot,
    label,
    card: {
      title: SHARE_MEAL_TITLE[slot],
      description,
      imageUrl: shareImageUrlOf(meal),
    },
  };
}
