import { router } from "expo-router";
import { useRef } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  findNodeHandle,
  type HostInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { MealRating } from "../../../domain/meal-rating.ts";
import type { MealView } from "../../../domain/week-plan-view.ts";
import { RecipeIcon } from "../recipes/recipe-icon";
import { type ColorToken, font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { OutlinePill } from "../ui/outline-pill";
import {
  firstMealReader,
  LEFTOVER_SLOT_SUFFIX,
  leftoverCellReader,
  MOVE_TITLE,
  PLACE_TITLE,
} from "./leftover-messages";
import { MealLeftoverLine } from "./meal-leftover-line";
import { MealMenu, type MealMenuItem, type MealMenuSection } from "./meal-menu";
import { MealRatingMark } from "./meal-rating-mark";
import {
  formatNutrition,
  forReader,
  RATING_LABELS,
  SLOT_LABELS,
} from "./plan-format";
import { CLEAR_RATING, RATING_SECTION_TITLE } from "./plan-messages";
import type { Notice } from "./plan-notices-context";
import { usePlanReveal } from "./plan-reveal-context";

/** 칸 오른쪽 안쪽 여백 (2.6: 12) */
const PADDING_RIGHT = space.sm;

type MealRowProps = {
  meal: MealView;
  /** 과거 주: 레시피 칸의 "…" 메뉴는 레시피 보기 하나, 외식·스킵·치팅 칸은 "…"가 없다 (design-v3 42.1) */
  readOnly: boolean;
  /** 다른 저장이 진행 중: "…"를 누를 수 없다 (2.7) */
  busy: boolean;
  /** 칸 안 알림 (간식이 함께 바뀜 등, 2.6) */
  notice: Notice | null;
  /** 교체 시트를 연다 (F2-05) */
  onSwap: () => void;
  /** 외식·스킵으로 표시 (F2-06) */
  onMarkOut: (kind: "eat_out" | "skip") => void;
  /** 외식·스킵 해제 (F2-06) */
  onReleaseOut: () => void;
  /** 남은 끼니 고르기 시트를 연다 (처음 끼니 칸, design-v3 38.4) */
  onLeftover: () => void;
  /** 먹은 뒤 평가 저장·바꾸기, null이면 지우기 (F2-18) */
  onRate: (rating: MealRating | null) => void;
  /** 이 칸의 저장이 진행 중이면 그 동작 ("…" 자리에 처리 중 표시, 2.6·2.7) */
  saving: MealSaving | null;
};

const SAVING_READER = {
  mark: "표시 중",
  release: "해제 중",
  swap: "저장 중",
  rate: "평가 저장 중",
} as const;

export type MealSaving = keyof typeof SAVING_READER;

/**
 * 평가할 수 있는 칸(서버의 ratingLock이 null)의 "먹은 뒤 평가" 구획 (12.2 표). 앱이 날짜로 다시 판단하지 않는다.
 * 이미 고른 값을 다시 고르면 아무것도 하지 않는다. 평가가 있으면 "평가 지우기"가 붙는다.
 */
function ratingSectionOf(
  meal: MealView,
  onRate: (rating: MealRating | null) => void,
): MealMenuSection | null {
  if (meal.ratingLock !== null) return null;
  const choose = (rating: MealRating) => ({
    checked: meal.rating === rating,
    onPress: () => {
      if (meal.rating !== rating) onRate(rating);
    },
  });
  return {
    title: RATING_SECTION_TITLE,
    items: [
      { label: RATING_LABELS.again, icon: "hand.thumbsup", ...choose("again") },
      { label: RATING_LABELS.meh, icon: "hand.thumbsdown", ...choose("meh") },
      ...(meal.rating === null
        ? []
        : [
            {
              label: CLEAR_RATING,
              icon: "xmark.circle" as const,
              onPress: () => onRate(null),
            },
          ]),
    ],
  };
}

/** kind별 둘째·셋째 줄 (docs/design-v2.md 2.6 표) */
function linesOf(meal: MealView): {
  name: string;
  nameColor: ColorToken;
  detail: string;
} {
  switch (meal.kind) {
    case "recipe":
      return {
        name: meal.recipe.name,
        nameColor: "ink",
        detail: formatNutrition(meal.recipe.kcal, meal.recipe.proteinG),
      };
    case "eat_out":
      return { name: "외식", nameColor: "inkMuted", detail: "장보기에서 빠짐" };
    case "skip":
      return { name: "스킵", nameColor: "inkMuted", detail: "장보기에서 빠짐" };
    case "cheat":
      return {
        name: "치팅밀",
        nameColor: "inkMuted",
        detail: "자유 메뉴 · 요일과 끼니는 설정에서",
      };
  }
}

/**
 * 끼니 칸 하나 (docs/design-v2.md 2.6): 끼니 이름 → 메뉴 이름(또는 외식·스킵·치팅밀) → 영양 또는 설명, 오른쪽 "…".
 * 치팅 칸은 "…" 자리를 비워 둔다. 과거 주는 "…"가 없다. 메뉴 이름은 자르지 않고 줄을 바꾼다.
 */
export function MealRow({
  meal,
  readOnly,
  busy,
  notice,
  onSwap,
  onMarkOut,
  onReleaseOut,
  onLeftover,
  onRate,
  saving,
}: MealRowProps) {
  const colors = useColors();
  const reveal = usePlanReveal();
  const noticeRef = useRef<HostInstance>(null);
  // 큰 글자면 그림을 칸 가운데가 아니라 글자 첫 줄 위에 맞춘다 (design-v3 39.4)
  const iconTop = useWindowDimensions().fontScale >= fontScale.stackAt;
  const slot = SLOT_LABELS[meal.slot];
  const { name, nameColor, detail } = linesOf(meal);
  // 두 끼 레시피의 처음 끼니·남은 끼니 칸 (design-v3 38.3)
  const leftover = meal.kind === "recipe" ? (meal.leftover ?? null) : null;
  const slotLine =
    leftover?.role === "leftover" ? `${slot} · ${LEFTOVER_SLOT_SUFFIX}` : slot;
  // 평가 표시는 레시피 칸에만 붙는다. 평가할 수 없게 된 칸(과거 주 등)도 있으면 그대로 보인다 (12.3)
  const rating = meal.kind === "recipe" ? meal.rating : null;
  // 휴지통에 있는 레시피 칸: 이름 뒤 "휴지통" 알약 (design-v3 36.5)
  const inTrash = meal.kind === "recipe" && meal.recipe.inTrash === true;
  const readerParts = [
    leftover?.role === "leftover" ? `${slot}, ${LEFTOVER_SLOT_SUFFIX}` : slot,
    inTrash ? `${name}, 휴지통에 있음` : name,
    detail,
  ];
  if (rating !== null) readerParts.push(`평가 ${RATING_LABELS[rating]}`);
  if (leftover !== null) {
    readerParts.push(
      leftover.role === "first"
        ? firstMealReader(leftover.at)
        : leftoverCellReader(leftover.of),
    );
  }

  function menuOf() {
    if (saving !== null) {
      return (
        <View style={styles.buttonSlot}>
          <ActivityIndicator accessibilityLabel={SAVING_READER[saving]} />
        </View>
      );
    }
    // 치팅 칸은 "…" 자리를 비워 둔다 (2.6). 과거 주의 외식·스킵 칸도 "…"가 없다 (42.1)
    if (meal.kind === "cheat" || (readOnly && meal.kind !== "recipe")) {
      return <View style={styles.buttonSlot} />;
    }
    // 레시피 보기 (design-v3 42장): 식단 탭 안으로 밀어 들어간다
    const recipeId = meal.kind === "recipe" ? meal.recipe.id : null;
    const viewItem: MealMenuItem = {
      label: "레시피 보기",
      icon: "book",
      onPress: () => router.push(`/recipe/${recipeId}`),
    };
    const viewSection: MealMenuSection | null =
      recipeId !== null ? { items: [viewItem] } : null;
    if (readOnly && viewSection !== null) {
      return (
        <MealMenu
          label={`${slot} 레시피 보기`}
          disabled={false}
          sections={[viewSection]}
        />
      );
    }
    const sections: MealMenuSection[] =
      meal.kind === "recipe"
        ? [
            {
              items: [
                {
                  label: "교체",
                  icon: "arrow.triangle.2.circlepath",
                  onPress: onSwap,
                },
                {
                  label: "외식으로 표시",
                  icon: "fork.knife",
                  onPress: () => onMarkOut("eat_out"),
                },
                {
                  label: "스킵으로 표시",
                  icon: "forward.end",
                  onPress: () => onMarkOut("skip"),
                },
              ],
            },
          ]
        : [
            {
              items: [
                {
                  label: meal.kind === "eat_out" ? "외식 해제" : "스킵 해제",
                  icon: "arrow.uturn.backward",
                  onPress: onReleaseOut,
                },
              ],
            },
          ];
    // 처음 끼니 칸: 구획 2에 남은 끼니 넣기·옮기기, 그다음 레시피 보기 (38.3 "…" 메뉴 표)
    if (leftover?.role === "first") {
      sections.push({
        items: [
          {
            label: leftover.at === null ? PLACE_TITLE : MOVE_TITLE,
            icon: "calendar.badge.plus",
            onPress: onLeftover,
          },
          viewItem,
        ],
      });
    } else if (viewSection !== null) sections.push(viewSection);
    const ratingSection = ratingSectionOf(meal, onRate);
    if (ratingSection !== null) sections.push(ratingSection);
    return (
      <MealMenu label={`${slot} 바꾸기`} disabled={busy} sections={sections} />
    );
  }

  return (
    <View style={styles.row} testID={`meal-${meal.slot}`}>
      {/* 그림 24 + 12. 외식·스킵·치팅은 같은 폭의 빈 자리 (design-v3 39.3) */}
      <View style={iconTop && styles.iconTop}>
        <RecipeIcon
          protein={meal.kind === "recipe" ? meal.recipe.mainProtein : undefined}
          size="meal"
        />
      </View>
      <View style={styles.text}>
        <View accessible accessibilityLabel={forReader(readerParts.join(", "))}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.slot, { color: colors.inkMuted }]}
          >
            {slotLine}
          </Text>
          <View style={styles.nameLine}>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.name, { color: colors[nameColor] }]}
            >
              {name}
            </Text>
            {inTrash && <OutlinePill label="휴지통" />}
          </View>
          <View style={styles.detailLine}>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.detail, { color: colors.inkMuted }]}
            >
              {detail}
            </Text>
            {rating !== null && <MealRatingMark rating={rating} />}
          </View>
          {leftover !== null && <MealLeftoverLine leftover={leftover} />}
        </View>
        {notice !== null && (
          <View
            ref={noticeRef}
            style={styles.notice}
            onLayout={() => {
              // 넣기·옮기기 결과 알림: 보이게 스크롤하고 VoiceOver 포커스를 옮긴다 (design-v3 38.5)
              const view = noticeRef.current;
              if (notice.reveal !== true || view === null) return;
              reveal?.(view);
              const handle = findNodeHandle(view);
              if (typeof handle === "number") {
                AccessibilityInfo.setAccessibilityFocus(handle);
              }
            }}
          >
            <NoticeLine kind={notice.kind} text={notice.text} />
          </View>
        )}
      </View>
      {menuOf()}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.mealRow,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.xs,
    paddingLeft: space.md,
    paddingRight: PADDING_RIGHT,
  },
  iconTop: { alignSelf: "flex-start" },
  text: { flex: 1 },
  slot: { ...font.footnote },
  // 알약은 이름 뒤 8, 넘치면 다음 줄로 (36.5)
  nameLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.xs,
  },
  name: { ...font.headline, flexShrink: 1 },
  // 평가 표시가 한 줄에 다 들어가지 않으면 평가 표시만 다음 줄로 (12.3)
  detailLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  detail: { ...font.subheadline, fontVariant: ["tabular-nums"] },
  buttonSlot: {
    width: size.moreButton,
    alignItems: "center",
    justifyContent: "center",
  },
  notice: { marginTop: space.xxs },
});
