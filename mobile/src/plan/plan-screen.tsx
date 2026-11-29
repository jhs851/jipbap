import { useFocusEffect } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, type ScrollViewInstance } from "react-native";
import { space } from "../theme/tokens";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { useReduceMotion } from "../ui/use-reduce-motion";
import { useWideLayout } from "../ui/use-wide-layout";
import { useViewedWeek } from "../viewed-week/viewed-week-context";
import { NarrowPlanLayout } from "./narrow-plan-layout";
import { PlanDaySection } from "./plan-day-section";
import { PlanFallbackScroll } from "./plan-fallback-scroll";
import { PlanInitialSkeleton } from "./plan-initial-skeleton";
import { scrollContentYBelowHeader } from "./plan-scroll";
import { PlanWeekSection } from "./plan-week-section";
import { useWeekPlan } from "./use-week-plan";
import { WidePlanLayout } from "./wide-plan-layout";

const REFRESH_FAILED =
  "새로 불러오지 못했습니다. 지금 보이는 내용은 마지막으로 불러온 것입니다.";

/**
 * 식단 화면 (docs/design-v2.md 2장, F2-03): 주 이동, 요일 줄, 고른 하루, 하루 합계, (초안이면) 7일 훑어보기.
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
  const wideDayScrollRef = useRef<ScrollViewInstance>(null);
  const dayRowYRef = useRef(0);

  const view = query.data;
  const loading = viewed !== null && view === undefined && !query.isError;

  useEffect(() => {
    errorAtRef.current = query.errorUpdatedAt;
  }, [query.errorUpdatedAt]);

  useEffect(() => {
    if (loading) AccessibilityInfo.announceForAccessibility("불러오는 중");
  }, [loading]);

  useFocusEffect(
    useCallback(() => () => setDismissedErrorAt(errorAtRef.current), []),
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

  function handlePickDay(date: string, from: "day-row" | "review") {
    pickDay(date);
    setDismissedErrorAt(query.errorUpdatedAt);
    if (wide) {
      // 넓은 배치: 하루 칸만 맨 위로. 주 칸은 스크롤하지 않는다 (2.12)
      scrollContentYBelowHeader(
        wideDayScrollRef.current,
        0,
        headerHeight,
        0,
        !reduceMotion,
      );
    } else if (from === "review") {
      // 좁은 배치: 요일 줄이 내비게이션 막대 바로 아래 + 8에 오게 (2.4, 8장 7번)
      scrollContentYBelowHeader(
        narrowScrollRef.current,
        dayRowYRef.current,
        headerHeight,
        space.xs,
        !reduceMotion,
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
        refreshFailed ? (
          <NoticeLine
            kind="failure"
            text={REFRESH_FAILED}
            action={{ label: "다시 시도", onPress: () => query.refetch() }}
          />
        ) : null
      }
      reviewExpanded={reviewExpanded}
      onToggleReview={() => setReviewExpanded((expanded) => !expanded)}
      onGoToWeek={goToWeek}
      onPickDay={handlePickDay}
      onDayRowLayout={(y) => {
        dayRowYRef.current = y;
      }}
    />
  );

  if (wide) {
    return (
      <WidePlanLayout
        dayScrollRef={wideDayScrollRef}
        weekSection={weekSection}
        daySection={
          <PlanDaySection
            view={view}
            selectedDay={viewed.day}
            today={viewed.today}
            topGap={space.xs}
          />
        }
        refreshing={pulling}
        onRefresh={refresh}
      />
    );
  }

  return (
    <NarrowPlanLayout
      scrollRef={narrowScrollRef}
      weekSection={weekSection}
      daySection={
        <PlanDaySection
          view={view}
          selectedDay={viewed.day}
          today={viewed.today}
          topGap={space.md}
        />
      }
      refreshing={pulling}
      onRefresh={refresh}
    />
  );
}
