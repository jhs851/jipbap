import { router, Stack, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import type {
  RecipeListView,
  RecipeSection,
  RecipeSectionKey,
} from "../../../domain/recipe-pool-view.ts";
import {
  clearRecipeAppliedNotice,
  useRecipeAppliedNotice,
} from "../assistant/recipe-applied-notice";
import { REFRESH_FAILED } from "../plan/plan-messages";
import { space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { blankListNotice } from "./blank-amount-messages";
import { RecipeListEmpty } from "./recipe-list-empty";
import { RecipeListSkeleton } from "./recipe-list-skeleton";
import { RecipeSlotGroup } from "./recipe-slot-group";
import { useRecipeTrash } from "./recipe-trash-requests";
import { TrashEntryGroup } from "./trash-entry-group";
import { useRecipeList } from "./use-recipe-list";

const SECTION_TITLES: Record<RecipeSectionKey, string> = {
  main: "점심·저녁",
  snack: "간식",
};

/**
 * 묶음 둘: 점심·저녁, 간식 (design-v3 37.3). 서버가 정렬한 sections를 그린다. 옛 groups를 그리면 점심·저녁 레시피가 두 번 보인다.
 * 서버는 늘 sections를 보낸다 (타입만 선택 항목). 없으면 빈 묶음 둘
 */
function sectionsOf(view: RecipeListView): readonly RecipeSection[] {
  return (
    view.sections ?? [
      { section: "main", activeCount: 0, totalCount: 0, recipes: [] },
      { section: "snack", activeCount: 0, totalCount: 0, recipes: [] },
    ]
  );
}

/**
 * 레시피 목록 (docs/design-v2.md 4.1, 4.2, F2-10). 큰 제목, 오른쪽 위 `plus`(레시피 추가).
 * 칸을 누르면 수정 폼, `plus`를 누르면 추가 폼으로 밀어 들어간다. 넓은 배치에서도 한 칸이다 (4.8).
 */
export function RecipeListScreen() {
  const colors = useColors();
  const query = useRecipeList();
  // 휴지통 칸의 개수 (design-v3 36.4). 읽지 못하면 칸을 두지 않는다 (목록은 그대로)
  const trash = useRecipeTrash();
  const trashCount = trash.data?.recipes.length ?? 0;
  const [pulling, setPulling] = useState(false);
  const view = query.data;
  // 말로 시키기로 레시피 줄을 적용한 뒤의 완료 알림 (18.2). 화면을 떠나면 지운다 (1.11)
  const applied = useRecipeAppliedNotice();
  useFocusEffect(useCallback(() => () => clearRecipeAppliedNotice(), []));

  useEffect(() => {
    if (view === undefined && !query.isError) {
      AccessibilityInfo.announceForAccessibility("불러오는 중");
    }
  }, [view, query.isError]);

  async function refresh() {
    clearRecipeAppliedNotice();
    setPulling(true);
    await Promise.all([query.refetch(), trash.refetch()]);
    setPulling(false);
  }

  const addRecipe = () => router.push("/recipes/new");
  const toolbar = (
    <Stack.Toolbar placement="right" tintColor={colors.accent}>
      <Stack.Toolbar.Button
        icon="plus"
        accessibilityLabel="레시피 추가"
        tintColor={colors.accent}
        onPress={addRecipe}
      >
        레시피 추가
      </Stack.Toolbar.Button>
    </Stack.Toolbar>
  );

  if (view === undefined) {
    return (
      <>
        {toolbar}
        <ReadableScroll
          testID="recipes-screen"
          onRefresh={query.isError ? refresh : undefined}
          refreshing={pulling}
        >
          {query.isError ? (
            <LoadError
              onRetry={() => query.refetch()}
              retrying={query.isFetching}
            />
          ) : (
            <RecipeListSkeleton />
          )}
        </ReadableScroll>
      </>
    );
  }

  const total = sectionsOf(view).reduce(
    (sum, section) => sum + section.totalCount,
    0,
  );
  // 분량 빈 줄이 있는 레시피 수 (휴지통 제외, 비활성 포함, 58.7-2)
  const blankCount = sectionsOf(view)
    .flatMap((section) => section.recipes)
    .filter((recipe) => recipe.hasBlankAmount === true).length;

  return (
    <>
      {toolbar}
      <ReadableScroll
        testID="recipes-screen"
        onRefresh={refresh}
        refreshing={pulling}
      >
        {query.isError && (
          <View style={styles.notice}>
            <NoticeLine
              kind="failure"
              text={REFRESH_FAILED}
              action={{ label: "다시 시도", onPress: () => query.refetch() }}
            />
          </View>
        )}
        {applied !== null && (
          <View style={styles.notice}>
            <NoticeLine kind="done" text={applied.text} />
          </View>
        )}
        {blankCount > 0 && (
          <View style={styles.blankNotice} testID="recipes-blank-notice">
            <NoticeLine kind="notice" text={blankListNotice(blankCount)} />
          </View>
        )}
        {total === 0 ? (
          <RecipeListEmpty onAdd={addRecipe} />
        ) : (
          sectionsOf(view).map((section) => (
            <RecipeSlotGroup
              key={section.section}
              title={SECTION_TITLES[section.section]}
              group={section}
              showMeals={section.section === "main"}
              onOpen={(recipeId) => router.push(`/recipes/${recipeId}`)}
            />
          ))
        )}
        {trashCount > 0 && (
          <TrashEntryGroup
            count={trashCount}
            onOpen={() => router.push("/recipes/trash")}
          />
        )}
      </ReadableScroll>
    </>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingBottom: space.xs },
  // 첫 묶음 제목 줄 위, 아래 16 (58.7-2). 묶음은 위 24를 스스로 둬서 그만큼 당긴다
  blankNotice: {
    paddingHorizontal: space.md,
    marginBottom: space.md - space.lg,
  },
});
