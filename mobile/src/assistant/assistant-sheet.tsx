import { useQueryClient } from "@tanstack/react-query";
import { router, Stack, usePathname } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AssistantProposalLine } from "../../../domain/assistant-action.ts";
import { daysBetween, weekStartOf } from "../../../domain/date.ts";
import type { Slot } from "../../../domain/recipe.ts";
import type { RecipeDraft } from "../../../domain/recipe-draft.ts";
import type { WeekPlanView } from "../../../domain/week-plan-view.ts";
import { requestPlanDay } from "../navigation/plan-day-request";
import { formatWeekLabel, formatWeekRange } from "../plan/plan-format";
import { usePlanNotices } from "../plan/plan-notices-context";
import { weekPlanQueryKey } from "../plan/use-week-plan";
import {
  hasOpenRecipeForm,
  hasUnsavedRecipeForm,
} from "../recipes/recipe-form-registry";
import { useFormIngredients } from "../recipes/recipe-requests";
import { useRecipeList } from "../recipes/use-recipe-list";
import { font, layout, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { useViewedWeek } from "../viewed-week/viewed-week-context";
import { AssistantApplyBar } from "./assistant-apply-bar";
import { applyTargetOf } from "./assistant-apply-target";
import { readAssistantDraft, writeAssistantDraft } from "./assistant-draft";
import { AssistantInput } from "./assistant-input";
import {
  COUNT_FROM,
  countNotice,
  DICTATION_HELP,
  EXAMPLES,
  MAX_TEXT_LENGTH,
  READING_LINK,
  READING_LINK_SLOW,
  RECIPE_DRAFT_BLOCKED,
  STOP_WAITING,
  tooLongNotice,
  WAITING,
  WAITING_SLOW,
} from "./assistant-messages";
import { AssistantResult } from "./assistant-result";
import { includedLines, unchosenCount } from "./assistant-selection";
import type { EntityNames } from "./assistant-settings-format";
import { AssistantSheetHeader } from "./assistant-sheet-header";
import { TAB_PATHS, tabOfPath } from "./assistant-tab";
import { setRecipeAppliedNotice } from "./recipe-applied-notice";
import { requestRecipeDraft } from "./recipe-draft-request";
import { setSettingsAppliedNotice } from "./settings-applied-notice";
import { setShoppingAppliedNotice } from "./shopping-applied-notice";
import {
  canSend,
  textLength,
  useAssistantSession,
} from "./use-assistant-session";

/**
 * 말로 시키기 확인 시트 (docs/design-v2.md 16.2~16.9, F2-24·F2-25). 대화 막대를 누른 탭의 화면 쌓임 위에 뜬다.
 * 위에서 아래로: 기준 줄(보던 주) → 입력칸 → (처음엔) 받아쓰기 도움말 → 결과 영역, 시트 아래에 적용 막대.
 * 닫으면(닫기, 아래로 쓸기, 취소) 아무것도 바뀌지 않는다. 적용하는 동안에는 닫히지 않는다.
 */
export function AssistantSheet() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const queryClient = useQueryClient();
  const notices = usePlanNotices();
  const { viewed, goToWeek } = useViewedWeek();
  const tab = tabOfPath(usePathname());
  const [text, setText] = useState(readAssistantDraft);
  const [sent, setSent] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);
  const headerRef = useRef<HostInstance>(null);

  function moveToWeek(weekStart: string, day: string | null) {
    if (day !== null) {
      requestPlanDay({ kind: "day", weekStart, day });
    } else if (viewed?.weekStart !== weekStart) {
      goToWeek(weekStart);
    }
  }

  function goToTab(target: keyof typeof TAB_PATHS) {
    if (target !== tab) router.navigate(TAB_PATHS[target]);
  }

  async function finishApply(lines: AssistantProposalLine[], applied: number) {
    const target = applyTargetOf(lines, applied);
    writeAssistantDraft("");
    // 설정·레시피 화면은 다시 읽은 값을 받을 때 이 알림을 본다 (18.2): 다시 읽기 전에 남긴다
    if (target.tab === "settings") setSettingsAppliedNotice(target.notice);
    if (target.tab === "recipes") {
      setRecipeAppliedNotice({
        text: target.notice,
        recipeIds: target.recipeIds,
      });
    }
    // 바뀐 식단·장보기·설정을 서버에서 다시 읽는다. 위젯·알림 예약도 다시 읽은 식단으로 바뀐다 (16.8, F2-25 3번)
    await queryClient.invalidateQueries();
    router.back();
    if (target.tab === "plan") {
      notices.clearNotices();
      notices.setWeekNotice(target.weekStart, target.notice);
      for (const snack of target.snackNotices) {
        notices.setMealNotice(snack.date, "snack", {
          kind: "notice",
          text: snack.text,
        });
      }
      moveToWeek(target.weekStart, target.day);
    } else if (target.tab === "shopping") {
      setShoppingAppliedNotice({
        weekStart: target.weekStart,
        text: target.notice,
      });
      moveToWeek(target.weekStart, null);
    }
    goToTab(target.tab);
  }

  /**
   * 레시피 초안: 시트를 닫고 레시피 탭의 목록 위에 초안으로 채운 추가 폼을 밀어 넣는다 (19.2). 뒤로 가면 목록이다.
   * 레시피 탭에 저장하지 않은 폼이 있으면 열지 않는다 (시트는 열린 채, 입력한 글은 남는다).
   */
  function openRecipeDraft(draft: RecipeDraft): boolean {
    if (hasUnsavedRecipeForm()) return false;
    writeAssistantDraft("");
    requestRecipeDraft(draft);
    router.back();
    // 고친 것 없는 폼이 열려 있으면 목록으로 돌아간 뒤 연다
    if (hasOpenRecipeForm()) router.navigate("/recipes");
    router.push("/recipes/new");
    return true;
  }

  const session = useAssistantSession({
    onRecipeDraft: openRecipeDraft,
    onApplied: finishApply,
  });
  const { phase, applyState, applying } = session;
  const waiting = phase.kind === "waiting";

  // 결과가 오면 키보드가 내려가고 VoiceOver 포커스가 결과 머리로 간다 (16.3, 16.10)
  useEffect(() => {
    if (phase.kind !== "result") return;
    Keyboard.dismiss();
    if (headerRef.current !== null) {
      AccessibilityInfo.sendAccessibilityEvent(headerRef.current, "focus");
    }
  }, [phase]);

  function send() {
    setSent(true);
    session.send(text);
  }

  const length = textLength(text);
  const proposal = phase.kind === "result" ? phase.proposal : null;
  const lines = proposal?.lines ?? [];
  const today = viewed?.today ?? "";
  // 설정·레시피 줄의 이름 (줄에는 id만 온다, 18.1): 그런 줄이 있을 때만 읽는다
  const recipeList = useRecipeList(
    lines.some((line) => line.preview.action.type === "set_recipe_active"),
  ).data;
  const ingredients = useFormIngredients(
    lines.some((line) =>
      ["set_staple", "set_ingredient_query"].includes(line.preview.action.type),
    ),
  ).data;
  const names: EntityNames = {
    recipeName: (id) =>
      recipeList?.groups
        .flatMap((group) => group.recipes)
        .find((recipe) => recipe.id === id)?.name ?? null,
    ingredientName: (id) =>
      ingredients?.find((item) => item.id === id)?.name ?? null,
  };
  const plans = (weekStart: string) =>
    queryClient.getQueryData<WeekPlanView>(weekPlanQueryKey(weekStart));
  const recipeNameOf = (date: string, slot: Slot) => {
    const day = plans(weekStartOf(date))?.plan?.days.find(
      (item) => item.date === date,
    );
    const meal = day?.meals.find((item) => item.slot === slot);
    return meal?.kind === "recipe" ? meal.recipe.name : null;
  };

  return (
    // collapsable={false}: 이 View가 납작해지면 react-native-screens가 시트 안 첫 스크롤을 찾아 시트 전체 크기로
    // 늘려(formSheet 스크롤 보정) 위쪽 막대 아래가 아니라 시트 맨 위에서 시작해 손잡이·제목·입력칸이 겹쳤다 (16.2, 심바 Duo).
    // 이 View가 남아 있으면 보정 대상이 없고, 시트 크기는 Yoga가 막대 → 스크롤 → 적용 막대로 나눈다
    <View
      testID="assistant-sheet"
      collapsable={false}
      // 시트는 Duo의 옆 레일보다 위에 그려지므로 좌우는 시트 자체 여백만 둔다 (심바 실기기)
      style={[styles.sheet, { paddingBottom: insets.bottom }]}
    >
      {/* 적용하는 동안에는 아래로 쓸어 닫지 못한다 (16.8, 1.12) */}
      <Stack.Screen options={{ gestureEnabled: !applying }} />
      <View style={styles.padded}>
        <AssistantSheetHeader
          onClose={() => router.back()}
          closeDisabled={applying}
        />
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View
          style={[styles.column, { maxWidth: layout.readableMax * fontScale }]}
        >
          {viewed !== null && (
            <Text style={[styles.basis, { color: colors.inkMuted }]}>
              {`${formatWeekLabel(
                daysBetween(weekStartOf(viewed.today), viewed.weekStart) / 7,
              )} · ${formatWeekRange(viewed.weekStart, viewed.today)} 기준`}
            </Text>
          )}
          <View style={styles.input}>
            <AssistantInput
              defaultValue={text}
              placeholder={EXAMPLES[tab]}
              onChangeText={(next) => {
                setText(next);
                writeAssistantDraft(next);
              }}
              onSend={send}
              sendable={canSend(text) && viewed !== null}
              waiting={waiting}
              locked={applying}
              inputRef={inputRef}
            />
          </View>
          {length > MAX_TEXT_LENGTH ? (
            <Text style={[styles.count, { color: colors.warn }]}>
              {tooLongNotice(length)}
            </Text>
          ) : length > COUNT_FROM ? (
            <Text style={[styles.count, { color: colors.inkMuted }]}>
              {countNotice(length)}
            </Text>
          ) : null}
          {waiting && (
            <View style={styles.notice}>
              <NoticeLine
                kind="progress"
                text={
                  phase.link
                    ? phase.slow
                      ? READING_LINK_SLOW
                      : READING_LINK
                    : phase.slow
                      ? WAITING_SLOW
                      : WAITING
                }
                action={{ label: STOP_WAITING, onPress: session.stop }}
              />
            </View>
          )}
          {phase.kind === "failed" && (
            <View style={styles.notice}>
              <NoticeLine kind="failure" text={phase.text} />
            </View>
          )}
          {!sent && (
            <Text style={[styles.help, { color: colors.inkMuted }]}>
              {DICTATION_HELP}
            </Text>
          )}
          {phase.kind === "draftBlocked" && (
            <View style={styles.result}>
              <NoticeLine kind="failure" text={RECIPE_DRAFT_BLOCKED} />
            </View>
          )}
          {proposal !== null && (
            <View style={styles.result}>
              <AssistantResult
                proposal={proposal}
                choices={session.choices}
                applyState={applyState}
                format={{ today, recipeNameOf, names }}
                onToggle={session.toggle}
                onChoose={session.choose}
                onGoToScreen={(screen) => {
                  router.back();
                  goToTab(screen);
                }}
                headerRef={headerRef}
              />
            </View>
          )}
        </View>
      </ScrollView>
      {lines.length > 0 && (
        <AssistantApplyBar
          includedCount={includedLines(lines, session.choices).length}
          unchosenCount={unchosenCount(lines, session.choices)}
          applyState={applyState}
          onCancel={() => router.back()}
          onApply={session.apply}
          onResend={send}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  padded: { paddingHorizontal: space.md },
  scroll: { flex: 1 },
  content: { paddingHorizontal: space.md, paddingBottom: space.lg },
  column: { width: "100%", alignSelf: "center" },
  basis: { ...font.footnote, textAlign: "center" },
  input: { marginTop: space.xs },
  count: { ...font.footnote, marginTop: space.xs },
  notice: { marginTop: space.xs },
  help: { ...font.footnote, marginTop: space.xs },
  result: { marginTop: space.lg },
});
