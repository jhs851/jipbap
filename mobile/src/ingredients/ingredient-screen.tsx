import { router, useFocusEffect } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { REFRESH_FAILED } from "../plan/plan-messages";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { SkeletonBlock } from "../ui/skeleton-block";
import { useRevealNoticeOn } from "../ui/use-reveal-notice-on";
import { IngredientBlank } from "./ingredient-blank";
import { IngredientDeleteGroup } from "./ingredient-delete-group";
import { headLineOf } from "./ingredient-format";
import { IngredientInfoGroup } from "./ingredient-info-group";
import {
  ALREADY_DELETED,
  blankUseFooter,
  NO_RECIPE_USE,
  NOT_FOUND_TITLE,
  recipesHeader,
} from "./ingredient-messages";
import {
  clearIngredientNotice,
  useIngredientNotice,
} from "./ingredient-notice";
import { IngredientRecipeRow } from "./ingredient-recipe-row";
import { useIngredientDetail } from "./ingredient-requests";
import { takeIngredientReturn } from "./ingredient-return";
import { IngredientUnitGroup } from "./ingredient-unit-group";
import { useIngredientActions } from "./use-ingredient-actions";
import { useRevealAfterReturn } from "./use-reveal-after-return";

/** 로딩 뼈대 높이 (58.3-5 상태 표) */
const SKELETON = {
  recipes: 132,
  unit: size.row * 2,
  info: size.row * 2,
} as const;

/**
 * 재료 화면 (design-v3 58.3): 재료 관리 칸을 누르면 밀어 들어온다. 알림 줄 자리 → 머리(이름·카테고리) → 쓰는 레시피 →
 * 단위 → 정보 → 재료 지우기. 당겨서 새로 고침, 다시 나타나면 다시 읽는다 (레시피 폼에서 채우고 돌아오면 바로 바뀌어 보인다).
 */
export function IngredientScreen({ ingredientId }: { ingredientId: string }) {
  const colors = useColors();
  const query = useIngredientDetail(ingredientId);
  const ingredient = query.data ?? null;
  const actions = useIngredientActions(ingredient);
  const notice = useIngredientNotice();
  const [pulling, setPulling] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const noticeRef = useRef<HostInstance>(null);
  const recipesHeaderRef = useRef<HostInstance>(null);
  const recipeRowViews = useRef(new Map<number, HostInstance>());
  const firstFocus = useRef(true);
  const latest = useRef(query);
  latest.current = query;

  // 단위를 바꾸고 돌아오면 맨 위(알림 줄과 쓰는 레시피 묶음)가 보이게 (58.6-5: 채울 레시피 목록으로 바로 가는 길)
  useRevealNoticeOn({
    notice,
    scrollRef,
    noticeRef,
    headingRef: null,
    visibleTop: useHeaderHeight(),
  });

  // 수정 폼에서 저장·비활성화·다시 활성화·삭제하고 돌아오면 다시 읽은 뒤 누른 칸이나 머리말로 (58.3-1)
  const afterReturn = useRevealAfterReturn({
    scrollRef,
    rowViews: recipeRowViews,
    headerRef: recipesHeaderRef,
  });
  const latestAfterReturn = useRef(afterReturn);
  latestAfterReturn.current = afterReturn;

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else
        latestAfterReturn.current(
          takeIngredientReturn(),
          latest.current.refetch(),
        );
      return () => clearIngredientNotice();
    }, []),
  );

  useEffect(() => {
    if (query.data === undefined && !query.isError) {
      AccessibilityInfo.announceForAccessibility("불러오는 중");
    }
  }, [query.data, query.isError]);

  async function refresh() {
    clearIngredientNotice();
    setPulling(true);
    await query.refetch();
    setPulling(false);
  }

  if (query.data === null) {
    return (
      <ReadableScroll testID="ingredient-screen">
        <IngredientBlank
          title={NOT_FOUND_TITLE}
          body={ALREADY_DELETED}
          testID="ingredient-not-found"
        />
      </ReadableScroll>
    );
  }

  if (ingredient === null) {
    return (
      <ReadableScroll
        testID="ingredient-screen"
        onRefresh={query.isError ? refresh : undefined}
        refreshing={pulling}
      >
        {query.isError ? (
          <LoadError
            onRetry={() => query.refetch()}
            retrying={query.isFetching}
          />
        ) : (
          <View testID="ingredient-skeleton">
            <View style={styles.headSkeleton}>
              <SkeletonBlock width="60%" height={font.title2.lineHeight} />
              <SkeletonBlock width="40%" height={font.subheadline.lineHeight} />
            </View>
            <FormGroup
              header={recipesHeader(null)}
              skeletonHeight={SKELETON.recipes}
            />
            <FormGroup header="단위" skeletonHeight={SKELETON.unit} />
            <FormGroup header="정보" skeletonHeight={SKELETON.info} />
            <IngredientDeleteGroup
              name={null}
              isFixedStaple={false}
              busyLabel={null}
              disabled
              failure={null}
              onDelete={() => {}}
            />
            <View style={styles.bottom} />
          </View>
        )}
      </ReadableScroll>
    );
  }

  const busy = actions.busy !== null;
  const hasBlank = ingredient.recipes.some(
    (use) => !use.inTrash && use.line.kind === "blank",
  );
  const nutritionEmpty =
    ingredient.unit !== null && ingredient.nutrition === null;

  return (
    <ReadableScroll
      testID="ingredient-screen"
      onRefresh={refresh}
      refreshing={pulling}
      scrollRef={scrollRef}
      scrollToOverflowEnabled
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
      {notice !== null && (
        <View ref={noticeRef} style={styles.notice} testID="ingredient-notice">
          <NoticeLine kind={notice.kind} text={notice.text} />
        </View>
      )}
      <View style={styles.head}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          accessibilityRole="header"
          style={[styles.name, { color: colors.ink }]}
        >
          {ingredient.name}
        </Text>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.headLine, { color: colors.inkMuted }]}
        >
          {headLineOf(ingredient)}
        </Text>
      </View>
      <FormGroup
        header={recipesHeader(ingredient.recipes.length)}
        headerRef={recipesHeaderRef}
        footer={
          hasBlank ? blankUseFooter(ingredient.name, nutritionEmpty) : undefined
        }
      >
        {ingredient.recipes.length === 0 ? (
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.empty, { color: colors.inkMuted }]}
          >
            {NO_RECIPE_USE}
          </Text>
        ) : (
          ingredient.recipes.map((use) => (
            <IngredientRecipeRow
              key={use.id}
              use={use}
              ingredientName={ingredient.name}
              disabled={busy}
              ref={(view) => {
                if (view === null) return;
                recipeRowViews.current.set(use.id, view);
                return () => {
                  recipeRowViews.current.delete(use.id);
                };
              }}
              onOpen={() =>
                router.push(`/settings/ingredient-recipe/${use.id}`)
              }
            />
          ))
        )}
      </FormGroup>
      <IngredientUnitGroup
        unit={ingredient.unit}
        busyLabel={actions.unitBusyLabel}
        disabled={busy}
        failure={actions.unitFailure}
        onPick={(unit) => void actions.startUnit(unit)}
      />
      <IngredientInfoGroup ingredient={ingredient} />
      <IngredientDeleteGroup
        name={ingredient.name}
        isFixedStaple={ingredient.isFixedStaple}
        busyLabel={actions.deleteBusyLabel}
        disabled={busy && actions.deleteBusyLabel === null}
        failure={actions.deleteFailure}
        onDelete={() => void actions.startDelete()}
      />
      <View style={styles.bottom} />
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingTop: space.xs },
  head: { paddingHorizontal: space.md, paddingTop: space.xs },
  headSkeleton: {
    paddingHorizontal: space.md,
    paddingTop: space.xs,
    gap: space.xxs,
  },
  name: { ...font.title2 },
  headLine: { ...font.subheadline, marginTop: space.xxs },
  empty: {
    ...font.body,
    minHeight: size.row,
    paddingHorizontal: space.md,
    paddingVertical: size.valueRowInset,
  },
  bottom: { height: space.lg },
});
