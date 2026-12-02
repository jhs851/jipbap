import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { Fragment, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { weekStartOf } from "../../../domain/date.ts";
import type { MealRef } from "../../../domain/plan.ts";
import { SLOTS, type Slot } from "../../../domain/recipe.ts";
import { font, haptic, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { NoticeLine } from "../ui/notice-line";
import { SecondaryButton } from "../ui/secondary-button";
import { SfSymbol } from "../ui/sf-symbol";
import { leftoverChangeNotice } from "./leftover-change-notices";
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
  const queryClient = useQueryClient();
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
      /** 바꾸는 칸이 남은 끼니 칸이면 그 처음 끼니 (design-v3 38.3) */
      reopenedFrom: MealRef | null;
    }) => saveMealSwap(date, target, recipeId),
    onMutate: ({ recipeId }) => {
      setNotice(null);
      setSavingId(recipeId);
    },
    onSettled: () => setSavingId(null),
    onSuccess: async (outcome, { slot: target, reopenedFrom }) => {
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
        reopenedFrom,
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
    // 아래 안전 영역은 시트 자리의 실제 값으로 둔다. useSafeAreaInsets는 시트 밖(탭 화면)의 값이라
    // 탭 바·대화 막대 높이만큼 아래가 과하게 비었다 (말로 시키기 시트와 같은 방식, 16.7)
    <SafeAreaView edges={["bottom"]} style={styles.sheet}>
      <ScrollView
        testID="swap-sheet"
        // 시트는 Duo의 옆 레일보다 위에 그려지므로 좌우는 시트 자체 여백만 둔다 (심바 실기기)
        contentContainerStyle={styles.content}
      >
        {/* 저장하는 동안에는 아래로 쓸어 닫지 못한다 (1.12) */}
        <Stack.Screen options={{ gestureEnabled: !saving }} />
        <View style={styles.header}>
          <View style={styles.headerSide} />
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: colors.ink }]}
          >
            {`${slotLabel} 교체`}
          </Text>
          <FadePressable
            accessibilityRole="button"
            accessibilityLabel="닫기"
            accessibilityState={{ disabled: saving }}
            disabled={saving}
            onPress={() => router.back()}
            style={styles.close}
          >
            <SfSymbol
              name="xmark"
              size={size.iconButton}
              color={saving ? colors.inkDisabled : colors.accent}
            />
          </FadePressable>
        </View>
        <Text style={[styles.current, { color: colors.inkMuted }]}>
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
              accessibilityRole="header"
              style={[styles.emptyTitle, { color: colors.ink }]}
            >
              {SWAP_EMPTY_TITLE}
            </Text>
            <Text style={[styles.emptyBody, { color: colors.inkMuted }]}>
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
                <Text style={[styles.guideText, { color: colors.inkMuted }]}>
                  {SWAP_ALL_STAY_MISSED}
                </Text>
              </View>
            )}
            <View style={[styles.group, { backgroundColor: colors.surface }]}>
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
                          reopenedFrom:
                            meal.leftover?.role === "leftover"
                              ? meal.leftover.of
                              : null,
                        }),
                      )
                    }
                  />
                </Fragment>
              ))}
            </View>
            <Text style={[styles.help, { color: colors.inkMuted }]}>
              {missed ? SWAP_HELP_MISSED : SWAP_HELP}
            </Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  content: { paddingHorizontal: space.md, paddingBottom: space.md },
  header: {
    minHeight: size.hit,
    flexDirection: "row",
    alignItems: "center",
  },
  headerSide: { width: size.hit },
  title: { ...font.headline, flex: 1, textAlign: "center" },
  close: {
    width: size.hit,
    height: size.hit,
    alignItems: "center",
    justifyContent: "center",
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
