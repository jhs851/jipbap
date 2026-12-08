import { useQueryClient } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { Fragment, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { weekStartOf } from "../../../domain/date.ts";
import type { MealRef } from "../../../domain/plan.ts";
import { SLOTS, type Slot } from "../../../domain/recipe.ts";
import { font, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { SecondaryButton } from "../ui/secondary-button";
import { SheetCloseButton } from "../ui/sheet-close-button";
import { useSheetGroupColors } from "../ui/sheet-group-colors";
import { SheetHeader } from "../ui/sheet-header";
import { useViewedWeek } from "../viewed-week/viewed-week-context";
import {
  consecutiveAlert,
  dayHeading,
  MOVE_ALERT_TITLE,
  MOVE_TITLE,
  moveAlertBody,
  NO_TARGET_ALL_OUT,
  NO_TARGET_LAST_MEAL,
  NO_TARGET_TITLE,
  OTHER_TWO_MEAL_TITLE,
  otherTwoMealBody,
  PLACE_TITLE,
  SHEET_HELP,
  sameDayAlert,
  sheetFirstLine,
} from "./leftover-messages";
import { LeftoverTargetRow } from "./leftover-target-row";
import {
  type LeftoverTargetCell,
  leftoverTargetDays,
  noTargetReason,
} from "./leftover-targets";
import { whenNoPlanWrite } from "./plan-refresh";
import { usePlaceLeftover } from "./use-place-leftover";
import { useWeekPlan } from "./use-week-plan";

type LeftoverSheetProps = {
  /** 처음 끼니 칸 */
  date: string;
  slot: string;
};

function isSlot(value: string): value is Slot {
  return (SLOTS as readonly string[]).includes(value);
}

/** 경고창의 제목과 본문 (38.5 표). 경고 없는 넣기는 null (확인 없이 바로 넣는다) */
function alertOf(
  cell: Extract<LeftoverTargetCell, { ok: true }>,
  input: {
    menuName: string;
    first: MealRef;
    current: MealRef | null;
    confirmed: boolean;
  },
): { title: string; body: string; action: string } | null {
  const targetMenu = cell.meal.kind === "recipe" ? cell.meal.recipe.name : "";
  const base = { ...input, target: cell, targetMenu };
  const dayAlert = cell.warnings.includes("consecutive_days")
    ? consecutiveAlert(base)
    : cell.warnings.includes("same_day")
      ? sameDayAlert(base)
      : null;
  const other = cell.warnings.includes("replaces_two_meal")
    ? otherTwoMealBody(cell, targetMenu, cell.otherLeftoverAt)
    : null;
  const warningBody = [dayAlert?.body, other].filter(Boolean).join(" ");
  if (input.current !== null) {
    return {
      title: MOVE_ALERT_TITLE,
      body: [moveAlertBody(input.current, cell), warningBody]
        .filter(Boolean)
        .join(" "),
      action: "옮기기",
    };
  }
  if (dayAlert === null && other === null) return null;
  return {
    title: dayAlert?.title ?? OTHER_TWO_MEAL_TITLE,
    body: warningBody,
    action: "넣기",
  };
}

/**
 * 남은 끼니 고르기 시트 (design-v3 38.4, F3-17). 이미 받은 주 식단으로 그리고 서버를 기다리지 않는다.
 * 처음 끼니 뒤의 같은 주 점심·저녁 칸을 날마다 묶어 보이고, 넣을 수 없는 칸도 이유와 함께 보인다.
 * 경고가 있는 칸과 옮기기는 경고창으로 확인한 뒤, 경고 없는 칸은 바로 넣는다 (38.5).
 */
export function LeftoverSheet({ date, slot }: LeftoverSheetProps) {
  const colors = useColors();
  const groupColors = useSheetGroupColors();
  const queryClient = useQueryClient();
  const [scrolled, setScrolled] = useState(false);
  const weekStart = weekStartOf(date);
  const { data: view } = useWeekPlan(weekStart);
  const today = useViewedWeek().viewed?.today ?? "";
  const meal = view?.plan?.days
    .find((day) => day.date === date)
    ?.meals.find((candidate) => candidate.slot === slot);
  const firstRole =
    meal?.kind === "recipe" && meal.leftover?.role === "first"
      ? meal.leftover
      : null;
  const first: MealRef = { date, slot: isSlot(slot) ? slot : "lunch" };
  const current = firstRole?.at ?? null;
  const confirmed = view?.plan?.status === "confirmed";
  const { place, saving, notice } = usePlaceLeftover({
    weekStart,
    first,
    current,
    confirmed,
    menuName: meal?.kind === "recipe" ? meal.recipe.name : "",
  });

  if (
    !isSlot(slot) ||
    view === undefined ||
    meal?.kind !== "recipe" ||
    firstRole === null
  ) {
    return null;
  }

  const menuName = meal.recipe.name;
  const days = leftoverTargetDays(view, first);
  const emptyReason = noTargetReason(days);
  const busy = saving !== null;

  function choose(cell: LeftoverTargetCell) {
    if (!cell.ok || cell.isCurrent) return;
    const target = { date: cell.date, slot: cell.slot };
    const run = () => whenNoPlanWrite(queryClient, () => place(target));
    const alert = alertOf(cell, { menuName, first, current, confirmed });
    if (alert === null) return run();
    Alert.alert(alert.title, alert.body, [
      { text: "취소", style: "cancel" },
      { text: alert.action, onPress: run },
    ]);
  }

  return (
    // 머리는 스크롤 밖 고정, 시트 바탕 surface (design-v3 33.2-1, 38.4). 머리와 스크롤만 시트의 직접 자식으로 둔다 (sheet-header.tsx)
    <>
      {/* 저장하는 동안에는 아래로 쓸어 닫지 못한다 (v2 1.12) */}
      <Stack.Screen
        options={{
          gestureEnabled: !busy,
          contentStyle: { backgroundColor: colors.surface },
        }}
      />
      <SheetHeader
        title={current === null ? PLACE_TITLE : MOVE_TITLE}
        scrolled={scrolled}
        trailing={<SheetCloseButton disabled={busy} />}
      />
      <ScrollView
        testID="leftover-sheet"
        style={styles.scroll}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        scrollEventThrottle={16}
        onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 0)}
      >
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.firstLine, { color: colors.inkMuted }]}
        >
          {sheetFirstLine(menuName, first)}
        </Text>
        {notice !== null && (
          <View style={styles.notice}>
            <NoticeLine kind={notice.kind} text={notice.text} />
          </View>
        )}
        {emptyReason !== null ? (
          <View style={styles.empty} testID="leftover-empty">
            <Text
              lineBreakStrategyIOS="hangul-word"
              accessibilityRole="header"
              style={[styles.emptyTitle, { color: colors.ink }]}
            >
              {NO_TARGET_TITLE}
            </Text>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.emptyBody, { color: colors.inkMuted }]}
            >
              {emptyReason === "last_meal"
                ? NO_TARGET_LAST_MEAL
                : NO_TARGET_ALL_OUT}
            </Text>
            <View style={styles.emptyButton}>
              <SecondaryButton label="닫기" onPress={() => router.back()} />
            </View>
          </View>
        ) : (
          <>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.help, { color: colors.inkMuted }]}
            >
              {SHEET_HELP}
            </Text>
            {days.map((day) => (
              <View key={day.date} style={styles.day}>
                <Text
                  lineBreakStrategyIOS="hangul-word"
                  accessibilityRole="header"
                  style={[styles.dayHeading, { color: colors.inkMuted }]}
                >
                  {dayHeading(day.date, today)}
                </Text>
                <View
                  style={[styles.group, { backgroundColor: groupColors.group }]}
                >
                  {day.cells.map((cell, index) => (
                    <Fragment key={cell.slot}>
                      {index > 0 && (
                        <View
                          style={[
                            styles.separator,
                            { backgroundColor: colors.line },
                          ]}
                        />
                      )}
                      <LeftoverTargetRow
                        cell={cell}
                        saving={
                          saving !== null &&
                          saving.date === cell.date &&
                          saving.slot === cell.slot
                        }
                        disabled={busy}
                        onPress={() => choose(cell)}
                      />
                    </Fragment>
                  ))}
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  // 내용 첫 줄은 머리 아래 16 (33.2-1)
  content: {
    paddingHorizontal: space.md,
    paddingTop: space.md,
    paddingBottom: space.md,
  },
  firstLine: { ...font.subheadline },
  notice: { marginTop: space.xs },
  help: { ...font.footnote, marginTop: space.sm },
  // 도움말 → 첫 묶음 머리말 16, 묶음 → 다음 머리말 16, 머리말 → 묶음 8 (38.4, v2 1.6)
  day: { marginTop: space.md },
  dayHeading: { ...font.footnote, marginBottom: space.xs },
  group: { borderRadius: radius.group, overflow: "hidden" },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
  // 위아래 32, 좌우 16, 가운데. 본문 → 24 → 닫기 (38.4)
  empty: {
    alignItems: "center",
    paddingVertical: space.xl,
    paddingHorizontal: space.md,
    gap: space.xs,
  },
  emptyTitle: { ...font.headline, textAlign: "center" },
  emptyBody: { ...font.footnote, textAlign: "center" },
  emptyButton: { alignSelf: "stretch", marginTop: space.lg - space.xs },
});
