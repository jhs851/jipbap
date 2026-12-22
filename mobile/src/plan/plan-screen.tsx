import { router, useFocusEffect } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  type ScrollViewInstance,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Slot } from "../../../domain/recipe.ts";
import { useNowMealShare } from "../kakao-share/use-now-meal-share";
import { useShareAction } from "../kakao-share/use-share-action";
import { useBottomAccessoryInset } from "../navigation/bottom-accessory-inset";
import { space } from "../theme/tokens";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { useReduceMotion } from "../ui/use-reduce-motion";
import { useWideLayout } from "../ui/use-wide-layout";
import { useViewedWeek } from "../viewed-week/viewed-week-context";
import { NarrowPlanLayout } from "./narrow-plan-layout";
import { PlanDaySection } from "./plan-day-section";
import { PlanFallbackScroll } from "./plan-fallback-scroll";
import { PlanHeaderToolbar } from "./plan-header-toolbar";
import { PlanInitialSkeleton } from "./plan-initial-skeleton";
import { REFRESH_FAILED } from "./plan-messages";
import { usePlanNotices } from "./plan-notices-context";
import { PlanRevealContext } from "./plan-reveal-context";
import { scrollContentYBelowHeader } from "./plan-scroll";
import { PlanWeekSection } from "./plan-week-section";
import { useMealOutActions } from "./use-meal-out-actions";
import { useMealRatingActions } from "./use-meal-rating-actions";
import { useNotificationRating } from "./use-notification-rating";
import { usePlanBusy } from "./use-plan-busy";
import { useWeekActions } from "./use-week-actions";
import { useWeekPlan } from "./use-week-plan";
import { WidePlanLayout } from "./wide-plan-layout";

/**
 * 식단 화면 (docs/design-v2.md 2장): 주 이동, 요일 줄, 고른 하루, 하루 합계, (초안이면) 7일 훑어보기 (F2-03),
 * 새로 짜기·확정 (F2-04), 끼니 "…" → 교체 시트 (F2-05), 외식·스킵 (F2-06), 먹은 뒤 평가 (F2-18).
 * 합계·판정·과거 주 여부는 서버 값(`GET /api/weeks/{weekStart}/plan`)을 그대로 그린다.
 * 배치는 창 크기로 고른다: 좁은 배치(한 줄 스크롤) / 넓은 배치(2.12 두 칸). 바뀌어도 보던 주·고른 요일·훑어보기 접힘은 그대로다.
 */
export function PlanScreen() {
  const wide = useWideLayout();
  const reduceMotion = useReduceMotion();
  const headerHeight = useHeaderHeight();
  const { viewed, phase, retry, goToWeek, pickDay } = useViewedWeek();
  const query = useWeekPlan(viewed?.weekStart ?? null);
  // 초안 훑어보기의 접힘: 앱이 꺼질 때까지만 기억한다. 두 배치가 같은 값 하나를 쓴다 (2.4, 1.16)
  const [reviewExpanded, setReviewExpanded] = useState(true);
  const [pulling, setPulling] = useState(false);
  // 다시 불러오기 실패 알림 줄을 지운 때의 오류 시각. 요일을 바꾸거나 화면을 떠나면 지운다 (1.11)
  const [dismissedErrorAt, setDismissedErrorAt] = useState(0);
  const errorAtRef = useRef(0);
  const narrowScrollRef = useRef<ScrollViewInstance>(null);
  const dayRowYRef = useRef(0);
  const contentHeightRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const scrollYRef = useRef(0);
  const { height: windowHeight } = useWindowDimensions();
  // 화면 안의 아래 안전 영역 = 탭 바가 차지하는 높이 (iOS가 스크롤 내용 아래에 더하는 여백)
  const screenInsets = useSafeAreaInsets();
  const accessoryInset = useBottomAccessoryInset();
  const notices = usePlanNotices();
  const clearNoticesRef = useRef(notices.clearNotices);
  const busy = usePlanBusy();
  const actions = useWeekActions({
    weekStart: viewed?.weekStart ?? "",
    onRegenerated: () => setReviewExpanded(true),
  });
  const outActions = useMealOutActions(viewed?.weekStart ?? "");
  const ratingActions = useMealRatingActions(viewed?.weekStart ?? "");
  const shareAction = useShareAction(viewed?.weekStart ?? "");

  const view = query.data;
  const nowMealShare = useNowMealShare(view);
  useNotificationRating(viewed?.weekStart ?? null, ratingActions.rateMeal);
  const loading = viewed !== null && view === undefined && !query.isError;

  useEffect(() => {
    errorAtRef.current = query.errorUpdatedAt;
  }, [query.errorUpdatedAt]);

  useEffect(() => {
    if (loading) AccessibilityInfo.announceForAccessibility("불러오는 중");
  }, [loading]);

  useEffect(() => {
    clearNoticesRef.current = notices.clearNotices;
  });

  // 화면을 떠나면 알림 줄과 칸 안 알림을 지운다 (1.11 "화면을 떠나면")
  useFocusEffect(
    useCallback(
      () => () => {
        setDismissedErrorAt(errorAtRef.current);
        clearNoticesRef.current();
      },
      [],
    ),
  );

  async function refresh() {
    setPulling(true);
    await query.refetch();
    setPulling(false);
  }

  if (viewed === null) {
    return phase === "failed" ? (
      <PlanFallbackScroll onRefresh={retry}>
        <LoadError onRetry={retry} retrying={false} />
      </PlanFallbackScroll>
    ) : (
      <PlanFallbackScroll>
        <PlanInitialSkeleton />
      </PlanFallbackScroll>
    );
  }

  if (view === undefined && query.isError) {
    return (
      <PlanFallbackScroll onRefresh={refresh} refreshing={pulling}>
        <LoadError
          onRetry={() => query.refetch()}
          retrying={query.isFetching}
        />
      </PlanFallbackScroll>
    );
  }

  const refreshFailed =
    view !== undefined &&
    query.isError &&
    query.errorUpdatedAt !== dismissedErrorAt;

  const weekNotice =
    notices.weekNotice?.weekStart === viewed.weekStart
      ? notices.weekNotice
      : null;

  function handleGoToWeek(weekStart: string) {
    notices.clearNotices();
    goToWeek(weekStart);
  }

  function handlePickDay(date: string, from: "day-row" | "review") {
    pickDay(date);
    notices.clearNotices();
    setDismissedErrorAt(query.errorUpdatedAt);
    // 넓은 배치: 하루 칸은 고른 날마다 새로 그려 맨 위(막대 바로 아래)에서 시작한다 (WidePlanLayout의 dayKey).
    // 계산으로 스크롤하면 Duo 안쪽 화면에서 막대 높이가 맞지 않아 위쪽이 막대에 가려졌다 (2026-11-29 실기기). 주 칸은 그대로다 (2.12)
    if (!wide && from === "review") {
      // 좁은 배치: 요일 줄이 내비게이션 막대 바로 아래 + 8에 오게 (2.4, 8장 7번)
      scrollContentYBelowHeader(
        narrowScrollRef.current,
        dayRowYRef.current,
        headerHeight,
        space.xs,
        !reduceMotion,
        {
          contentHeight: contentHeightRef.current,
          viewportHeight: viewportHeightRef.current,
          // 탭 바 + 그 위 대화 막대 (16.1)
          bottomInset: screenInsets.bottom + accessoryInset,
        },
      );
    }
  }

  const weekSection = (
    <PlanWeekSection
      weekStart={viewed.weekStart}
      today={viewed.today}
      selectedDay={viewed.day}
      view={view}
      notice={
        weekNotice !== null ? (
          <NoticeLine
            kind={weekNotice.kind}
            text={weekNotice.text}
            actionBelow
            action={
              weekNotice.toRecipes === true
                ? {
                    label: "레시피 화면으로 가기",
                    onPress: () => router.navigate("/recipes"),
                  }
                : undefined
            }
          />
        ) : refreshFailed ? (
          <NoticeLine
            kind="failure"
            text={REFRESH_FAILED}
            action={{ label: "다시 시도", onPress: () => query.refetch() }}
          />
        ) : null
      }
      reviewExpanded={reviewExpanded}
      onToggleReview={() => setReviewExpanded((expanded) => !expanded)}
      onGoToWeek={handleGoToWeek}
      onPickDay={handlePickDay}
      onDayRowLayout={(y) => {
        dayRowYRef.current = y;
      }}
    />
  );

  const dayActions = {
    busy,
    regenerating: actions.regenerating,
    onRegenerate: actions.regenerateNow,
    noticeOf: notices.mealNotice,
    onSwap: (date: string, slot: Slot) => {
      notices.clearNotices();
      router.push({ pathname: "/swap", params: { date, slot } });
    },
    onLeftover: (date: string, slot: Slot) => {
      notices.clearNotices();
      router.push({ pathname: "/leftover", params: { date, slot } });
    },
    onMarkOut: outActions.markOut,
    onReleaseOut: outActions.releaseOut,
    onRate: ratingActions.rateMeal,
    savingOf: (date: string, slot: Slot) => {
      const saving = outActions.savingMeal;
      if (saving !== null && saving.date === date && saving.slot === slot) {
        return saving.action;
      }
      const rating = ratingActions.ratingMeal;
      return rating !== null && rating.date === date && rating.slot === slot
        ? "rate"
        : null;
    },
  };

  const toolbar = (
    <PlanHeaderToolbar
      view={view}
      busy={busy}
      confirming={actions.confirming}
      onRegenerate={actions.regenerateWithConfirm}
      onConfirm={actions.confirm}
      share={nowMealShare}
      onShare={shareAction}
    />
  );

  if (wide) {
    return (
      <>
        {toolbar}
        <WidePlanLayout
          dayKey={viewed.day}
          weekSection={weekSection}
          daySection={
            <PlanDaySection
              view={view}
              selectedDay={viewed.day}
              today={viewed.today}
              topGap={space.xs}
              {...dayActions}
            />
          }
          refreshing={pulling}
          onRefresh={refresh}
        />
      </>
    );
  }

  // 칸 안 알림 줄의 아래 끝이 말로 시키기 막대 위(+ 아래 여백 16)에 오게 스크롤한다. 이미 보이면 그대로 (design-v3 38.5)
  function revealNotice(view: HostInstance) {
    view.measureInWindow((_x, y, _width, height) => {
      const visibleBottom =
        windowHeight - screenInsets.bottom - accessoryInset - space.md;
      const overflow = y + height - visibleBottom;
      if (overflow <= 0) return;
      narrowScrollRef.current?.scrollTo({
        y: scrollYRef.current + overflow,
        animated: !reduceMotion,
      });
    });
  }

  return (
    <PlanRevealContext value={revealNotice}>
      {toolbar}
      <NarrowPlanLayout
        scrollRef={narrowScrollRef}
        weekSection={weekSection}
        daySection={
          <PlanDaySection
            view={view}
            selectedDay={viewed.day}
            today={viewed.today}
            topGap={space.md}
            {...dayActions}
          />
        }
        refreshing={pulling}
        onRefresh={refresh}
        onContentHeight={(height) => {
          contentHeightRef.current = height;
        }}
        onViewportHeight={(height) => {
          viewportHeightRef.current = height;
        }}
        onScrollY={(y) => {
          scrollYRef.current = y;
        }}
      />
    </PlanRevealContext>
  );
}
