import { router, Stack } from "expo-router";
import { useEffect, useState } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { REFRESH_FAILED } from "../plan/plan-messages";
import { font, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { SfSymbol } from "../ui/sf-symbol";
import { blankViewNotice } from "./blank-amount-messages";
import { useRecipeEdit } from "./recipe-requests";
import { RecipeViewHead } from "./recipe-view-head";
import { RecipeViewIngredients } from "./recipe-view-ingredients";
import { RecipeViewMissing } from "./recipe-view-missing";
import { RecipeViewNutrition } from "./recipe-view-nutrition";
import { RecipeViewSkeleton } from "./recipe-view-skeleton";
import { RecipeViewSteps } from "./recipe-view-steps";

const IN_TRASH_GUIDE =
  "휴지통에 있는 레시피입니다. 고치려면 레시피 탭의 휴지통에서 되살려 주세요.";

/**
 * 레시피 보기 (design-v3 42장): 식단 칸 "…" → 레시피 보기로 식단 탭 안에 밀어 들어온다. 읽기 전용.
 * 머리 → (휴지통이면 안내 상자) → 영양 → 재료 → 만드는 법. 오른쪽 위 수정(휴지통 레시피는 없음)은 식단 탭 위로 수정 폼을 연다.
 */
export function RecipeViewScreen({ recipeId }: { recipeId: string }) {
  const colors = useColors();
  const query = useRecipeEdit(recipeId);
  const [pulling, setPulling] = useState(false);
  const view = query.data;

  useEffect(() => {
    if (view === undefined && !query.isError) {
      AccessibilityInfo.announceForAccessibility("불러오는 중");
    }
  }, [view, query.isError]);

  async function refresh() {
    setPulling(true);
    await query.refetch();
    setPulling(false);
  }

  const inTrash = (view?.recipe.hiddenAt ?? null) !== null;
  const toolbar =
    view === undefined || view === null || inTrash ? null : (
      <Stack.Toolbar placement="right" tintColor={colors.accent}>
        <Stack.Toolbar.Button
          variant="plain"
          tintColor={colors.accent}
          onPress={() => router.push(`/recipe-edit/${recipeId}`)}
        >
          수정
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
    );

  if (view === undefined) {
    return (
      <ReadableScroll
        testID="recipe-view-screen"
        onRefresh={query.isError ? refresh : undefined}
        refreshing={pulling}
      >
        {query.isError ? (
          <LoadError
            onRetry={() => query.refetch()}
            retrying={query.isFetching}
          />
        ) : (
          <RecipeViewSkeleton />
        )}
      </ReadableScroll>
    );
  }
  if (view === null) {
    return (
      <ReadableScroll testID="recipe-view-screen">
        <RecipeViewMissing />
      </ReadableScroll>
    );
  }

  const { recipe, ingredients } = view;
  // 분량 빈 재료 이름 (58.7-3), 재료 줄 순서
  const blankNames = recipe.lines
    .filter((line) => line.amountBlank === true)
    .map(
      (line) =>
        ingredients.find((item) => item.id === line.ingredientId)?.name ?? "",
    )
    .filter((name) => name !== "");
  return (
    <>
      {toolbar}
      <ReadableScroll
        testID="recipe-view-screen"
        onRefresh={refresh}
        refreshing={pulling}
      >
        <RecipeViewHead recipe={recipe} />
        {inTrash && (
          <View
            style={[styles.guide, { backgroundColor: colors.surfaceMuted }]}
            accessible
            accessibilityLabel={IN_TRASH_GUIDE}
          >
            <SfSymbol
              name="info.circle.fill"
              textStyle="footnote"
              color={colors.inkMuted}
            />
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.guideText, { color: colors.ink }]}
            >
              {IN_TRASH_GUIDE}
            </Text>
          </View>
        )}
        {blankNames.length > 0 && (
          <View style={styles.blankNotice} testID="recipe-view-blank-notice">
            <NoticeLine
              kind="notice"
              text={blankViewNotice(blankNames, inTrash)}
            />
          </View>
        )}
        {query.isError && (
          <View style={styles.notice}>
            <NoticeLine
              kind="failure"
              text={REFRESH_FAILED}
              action={{ label: "다시 시도", onPress: () => query.refetch() }}
            />
          </View>
        )}
        <RecipeViewNutrition recipe={recipe} />
        <RecipeViewIngredients recipe={recipe} ingredients={ingredients} />
        <RecipeViewSteps steps={recipe.steps} inTrash={inTrash} />
        <View style={styles.bottom} />
      </ReadableScroll>
    </>
  );
}

const styles = StyleSheet.create({
  // 안내 상자 (v2 1.7): 바탕 surfaceMuted, radius.control, 안쪽 12, 아이콘 + 8 + footnote ink (42.3)
  guide: {
    marginTop: space.md,
    marginHorizontal: space.md,
    padding: space.sm,
    borderRadius: radius.control,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xs,
  },
  guideText: { ...font.footnote, flex: 1 },
  notice: { paddingHorizontal: space.md, paddingTop: space.xs },
  // 머리(휴지통이면 안내 상자) 아래 8 (58.7-3)
  blankNotice: { paddingHorizontal: space.md, paddingTop: space.xs },
  bottom: { height: space.lg },
});
