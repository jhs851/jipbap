import { router, Stack, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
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
import { LIST_SLOT_ORDER } from "./recipe-format";
import { RecipeListEmpty } from "./recipe-list-empty";
import { RecipeListSkeleton } from "./recipe-list-skeleton";
import { RecipeSlotGroup } from "./recipe-slot-group";
import { useRecipeTrash } from "./recipe-trash-requests";
import { TrashEntryGroup } from "./trash-entry-group";
import { useRecipeList } from "./use-recipe-list";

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

  const total = view.groups.reduce((sum, group) => sum + group.totalCount, 0);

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
        {total === 0 ? (
          <RecipeListEmpty onAdd={addRecipe} />
        ) : (
          LIST_SLOT_ORDER.map((slot) => {
            const group = view.groups.find(
              (candidate) => candidate.slot === slot,
            );
            return group === undefined ? null : (
              <RecipeSlotGroup
                key={slot}
                group={group}
                onOpen={(recipeId) => router.push(`/recipes/${recipeId}`)}
              />
            );
          })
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
});
