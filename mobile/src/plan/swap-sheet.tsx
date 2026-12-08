import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { Fragment, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { weekStartOf } from "../../../domain/date.ts";
import { SLOTS, type Slot } from "../../../domain/recipe.ts";
import { font, haptic, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { SecondaryButton } from "../ui/secondary-button";
import { SfSymbol } from "../ui/sf-symbol";
import { SheetCloseButton } from "../ui/sheet-close-button";
import { useSheetGroupColors } from "../ui/sheet-group-colors";
import { SheetHeader } from "../ui/sheet-header";
import {
  type CellBefore,
  cellBefore,
  leftoverChangeNotice,
} from "./leftover-change-notices";
import { formatDayShort, SLOT_LABELS } from "./plan-format";
import {
  refusalMessage,
  SAVE_FAILED,
  SWAP_ALL_STAY_MISSED,
  SWAP_EMPTY_BODY,
  SWAP_EMPTY_BODY_MISSED,
  SWAP_EMPTY_TITLE,
  SWAP_HELP,
  SWAP_HELP_MISSED,
  snackChangedNotice,
} from "./plan-messages";
import { type Notice, usePlanNotices } from "./plan-notices-context";
import {
  PLAN_WRITE_KEY,
  refreshAfterPlanWrite,
  rereadAfterUncertainWrite,
  whenNoPlanWrite,
} from "./plan-refresh";
import { saveMealSwap } from "./plan-writes";
import { SwapCandidateRow } from "./swap-candidate-row";
import { useWeekPlan } from "./use-week-plan";

type SwapSheetProps = {
  date: string;
  slot: string;
};

function isSlot(value: string): value is Slot {
  return (SLOTS as readonly string[]).includes(value);
}

/**
 * 교체 시트 (docs/design-v2.md 2.8, F2-05). 후보는 이미 받은 한 주 식단(`swapCandidates`)에서 고른다. 서버를 기다리지 않는다.
 * 후보를 누르면 확인 없이 바로 저장하고, 저장하는 동안 다른 줄과 닫기를 막는다 (1.12). 저장되면 시트가 닫힌다.
 */
export function SwapSheet({ date, slot }: SwapSheetProps) {
  const colors = useColors();
  const groupColors = useSheetGroupColors();
  const queryClient = useQueryClient();
  const [scrolled, setScrolled] = useState(false);
  const notices = usePlanNotices();
  const weekStart = weekStartOf(date);
  const { data: view } = useWeekPlan(weekStart);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);

  const swap = useMutation({
    mutationKey: PLAN_WRITE_KEY,
    mutationFn: ({
      slot: target,
      recipeId,
    }: {
      slot: Slot;
      recipeId: number;
      /** 바꾸기 전의 그 칸 (두 끼 칸 알림, design-v3 38.3) */
      before: CellBefore;
    }) => saveMealSwap(date, target, recipeId),
    onMutate: ({ recipeId }) => {
      setNotice(null);
      setSavingId(recipeId);
    },
    onSettled: () => setSavingId(null),
    onSuccess: async (outcome, { slot: target, before }) => {
      if (outcome.kind !== "success") {
        setNotice({
          kind: "failure",
          text:
            outcome.kind === "rejected"
              ? refusalMessage(outcome.body.reason)
              : SAVE_FAILED,
        });
        if (outcome.kind === "unexpected") {
          rereadAfterUncertainWrite(queryClient, weekStart);
        }
        haptic.error();
        return;
      }
      await refreshAfterPlanWrite(queryClient, weekStart);
      router.back();
      const change = outcome.body.snackChange;
      const leftoverNotice = leftoverChangeNotice(
        before,
        outcome.body.leftoverRefill,
      );
      if (leftoverNotice !== null) {
        notices.setMealNotice(date, target, leftoverNotice);
      }
      const refilled = leftoverNotice?.kind === "notice";
      if (change === null) {
        if (refilled) haptic.warning();
        else haptic.light();
        return;
      }
      notices.setMealNotice(date, "snack", {
        kind: "notice",
        text: snackChangedNotice(
          SLOT_LABELS[target],
          change.from.name,
          change.to.name,
        ),
      });
      haptic.warning();
    },
    onError: () => {
      setNotice({ kind: "failure", text: SAVE_FAILED });
      rereadAfterUncertainWrite(queryClient, weekStart);
      haptic.error();
    },
  });

  if (!isSlot(slot)) return null;
  const day = view?.plan?.days.find((candidate) => candidate.date === date);
  const meal = day?.meals.find((candidate) => candidate.slot === slot);
  if (day === undefined || meal === undefined || meal.kind !== "recipe") {
    return null;
  }

  const saving = savingId !== null;
  const missed = day.verdict.status === "missed";
  // 기준 벗어남인 날: "넣으면 기준 충족" 후보를 먼저 (각 묶음 안은 서버 순서, 2.8)
  const candidates = missed
    ? [
        ...meal.swapCandidates.filter((candidate) => !candidate.staysMissed),
        ...meal.swapCandidates.filter((candidate) => candidate.staysMissed),
      ]
    : meal.swapCandidates;
  const allStayMissed =
    missed &&
    candidates.length > 0 &&
    candidates.every((candidate) => candidate.staysMissed);
  const slotLabel = SLOT_LABELS[slot];

  return (
    // 머리는 스크롤 밖 고정, 시트 바탕 surface (design-v3 33.2-1, v2 2.8). 머리와 스크롤만 시트의 직접 자식으로 둔다 (sheet-header.tsx)
    <>
      {/* 저장하는 동안에는 아래로 쓸어 닫지 못한다 (1.12) */}
      <Stack.Screen
        options={{
          gestureEnabled: !saving,
          contentStyle: { backgroundColor: colors.surface },
        }}
      />
      <SheetHeader
        title={`${slotLabel} 교체`}
        scrolled={scrolled}
        trailing={<SheetCloseButton disabled={saving} />}
      />
      <ScrollView
        testID="swap-sheet"
        style={styles.scroll}
        // 시트는 Duo의 옆 레일보다 위에 그려지므로 좌우는 시트 자체 여백만 둔다 (심바 실기기)
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        scrollEventThrottle={16}
        onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 0)}
      >
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.current, { color: colors.inkMuted }]}
        >
          {`${formatDayShort(date)} · 지금 메뉴: ${meal.recipe.name}`}
        </Text>
        {notice !== null && (
          <View style={styles.notice}>
            <NoticeLine kind={notice.kind} text={notice.text} />
          </View>
        )}
        {candidates.length === 0 ? (
          <View style={styles.empty} testID="swap-empty">
            <Text
              lineBreakStrategyIOS="hangul-word"
              accessibilityRole="header"
              style={[styles.emptyTitle, { color: colors.ink }]}
            >
              {SWAP_EMPTY_TITLE}
            </Text>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.emptyBody, { color: colors.inkMuted }]}
            >
              {missed ? SWAP_EMPTY_BODY_MISSED : SWAP_EMPTY_BODY}
            </Text>
            <View style={styles.emptyButton}>
              <SecondaryButton label="닫기" onPress={() => router.back()} />
            </View>
          </View>
        ) : (
          <>
            {allStayMissed && (
              <View
                style={[styles.guide, { backgroundColor: colors.surfaceMuted }]}
              >
                <SfSymbol
                  name="info.circle.fill"
                  textStyle="footnote"
                  color={colors.inkMuted}
                />
                <Text
                  lineBreakStrategyIOS="hangul-word"
                  style={[styles.guideText, { color: colors.inkMuted }]}
                >
                  {SWAP_ALL_STAY_MISSED}
                </Text>
              </View>
            )}
            <View
              style={[styles.group, { backgroundColor: groupColors.group }]}
            >
              {candidates.map((candidate, index) => (
                <Fragment key={candidate.recipe.id}>
                  {index > 0 && (
                    <View
                      style={[
                        styles.separator,
                        { backgroundColor: colors.line },
                      ]}
                    />
                  )}
                  <SwapCandidateRow
                    candidate={candidate}
                    showJudgement={missed}
                    saving={savingId === candidate.recipe.id}
                    disabled={saving}
                    onPress={() =>
                      whenNoPlanWrite(queryClient, () =>
                        swap.mutate({
                          slot,
                          recipeId: candidate.recipe.id,
                          before: cellBefore(queryClient, weekStart, {
                            date,
                            slot,
                          }),
                        }),
                      )
                    }
                  />
                </Fragment>
              ))}
            </View>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.help, { color: colors.inkMuted }]}
            >
              {missed ? SWAP_HELP_MISSED : SWAP_HELP}
            </Text>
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
  current: { ...font.subheadline },
  notice: { marginTop: space.xs },
  guide: {
    marginTop: space.sm,
    borderRadius: radius.control,
    padding: space.sm,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xxs,
  },
  guideText: { ...font.footnote, flex: 1 },
  group: {
    marginTop: space.sm,
    borderRadius: radius.group,
    overflow: "hidden",
  },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
  help: { ...font.footnote, marginTop: space.sm },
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
