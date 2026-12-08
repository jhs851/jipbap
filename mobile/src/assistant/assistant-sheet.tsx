import { useQueryClient } from "@tanstack/react-query";
import { router, Stack, useNavigation, usePathname } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  type HostInstance,
  Keyboard,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type {
  AssistantProposal,
  AssistantProposalLine,
} from "../../../domain/assistant-action.ts";
import { daysBetween, weekStartOf } from "../../../domain/date.ts";
import type { RecipeDraft } from "../../../domain/recipe-draft.ts";
import {
  BODY_PROFILE_PATH,
  storageConsentHref,
} from "../body-profile/body-consent-paths";
import { setBodyStandardNotice } from "../body-profile/body-standard-notice";
import { useBodyConsent } from "../body-profile/use-body-consent";
import { requestPlanDay } from "../navigation/plan-day-request";
import { formatWeekLabel, formatWeekRange } from "../plan/plan-format";
import { usePlanNotices } from "../plan/plan-notices-context";
import {
  hasOpenRecipeForm,
  hasUnsavedRecipeForm,
} from "../recipes/recipe-form-registry";
import {
  font,
  fontScale as fontScaleToken,
  layout,
  space,
} from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { SheetCloseButton } from "../ui/sheet-close-button";
import { SheetHeader } from "../ui/sheet-header";
import { useViewedWeek } from "../viewed-week/viewed-week-context";
import { AssistantApplyBar } from "./assistant-apply-bar";
import { AssistantApplyControls } from "./assistant-apply-controls";
import { applyTargetOf } from "./assistant-apply-target";
import {
  isStandardLine,
  standardOf,
  standardWarningTexts,
} from "./assistant-body-format";
import {
  OPEN_BODY_PROFILE,
  WARNING_APPLY_ADVICE,
  WARNING_APPLY_CANCEL,
  WARNING_APPLY_OK,
  WARNING_APPLY_TITLE,
} from "./assistant-body-messages";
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
  SHEET_TITLE,
  STOP_WAITING,
  tooLongNotice,
  WAITING,
  WAITING_SLOW,
} from "./assistant-messages";
import { AssistantResult } from "./assistant-result";
import { includedLines, unchosenCount } from "./assistant-selection";
import { TAB_PATHS, tabOfPath } from "./assistant-tab";
import { BodyAiConsentContent } from "./body-ai-consent-content";
import { BodyNoticeResult } from "./body-notice-result";
import {
  CONTINUE_PLACEHOLDER,
  CONVERSATION_ENDED_ELSEWHERE,
  HISTORY_NOTICE,
  NEW_CONVERSATION,
  TURN_LIMIT_REACHED,
  TURN_LIMIT_WITH_LINES,
} from "./conversation-messages";
import { setRecipeAppliedNotice } from "./recipe-applied-notice";
import { requestRecipeDraft } from "./recipe-draft-request";
import { setSettingsAppliedNotice } from "./settings-applied-notice";
import { setShoppingAppliedNotice } from "./shopping-applied-notice";
import { TalkBottomBar } from "./talk-bottom-bar";
import {
  canContinue,
  remainingTurnsNotice,
  replyHasLines,
} from "./talk-conversation";
import { TalkEndedPanel } from "./talk-ended-panel";
import {
  TALK_CONVERSATION_DETENTS,
  TALK_SHEET_OPTIONS,
} from "./talk-sheet-options";
import { TalkTurns } from "./talk-turns";
import {
  canSend,
  type SessionPhase,
  textLength,
  useAssistantSession,
} from "./use-assistant-session";
import { useKeyboardOverlap } from "./use-keyboard-overlap";
import { useLineFormat } from "./use-line-format";
import { useStopTalkGuard } from "./use-stop-talk-guard";

/** 기다리는 동안의 진행 알림 글 (16.3, 19.1) */
function waitingText(phase: Extract<SessionPhase, { kind: "waiting" }>) {
  if (phase.link) return phase.slow ? READING_LINK_SLOW : READING_LINK;
  return phase.slow ? WAITING_SLOW : WAITING;
}

/**
 * 말로 시키기 확인 시트 (docs/design-v2.md 16.2~16.9, F2-24·F2-25). 대화 막대를 누른 탭의 화면 쌓임 위에 뜬다.
 * 머리는 스크롤 밖 고정, 시트 바탕 surface (design-v3 33.2-1, 45.1).
 * - 한 문장 일: 기준 줄(보던 주) → 입력칸 → (처음엔) 받아쓰기 도움말 → 결과 영역, 시트 아래에 적용 막대.
 * - 되묻기가 오면 대화 모양 (design-v3 45장): 기준 줄 → 기록 안내 줄 → 주고받은 말, 시트 아래에 아래 막대(입력칸·적용 부분).
 * 한 문장 일은 닫으면(닫기, 아래로 쓸기, 취소) 아무것도 바뀌지 않는다. 대화 중이면 그만둘지 묻는다 (45.8).
 * 적용하는 동안에는 닫히지 않는다.
 */
export function AssistantSheet() {
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  /** 글자 배율 1.5 이상: ① 알림 줄은 스크롤 끝, 입력칸 1줄, 새 응답은 AI 응답의 시작으로 (45.4 "큰 글자") */
  const largeText = fontScale >= fontScaleToken.stackAt;
  const queryClient = useQueryClient();
  const notices = usePlanNotices();
  const { viewed, goToWeek } = useViewedWeek();
  const tab = tabOfPath(usePathname());
  const navigation = useNavigation();
  const bodyConsent = useBodyConsent();
  const [text, setText] = useState(readAssistantDraft);
  const [reply, setReply] = useState("");
  const [sent, setSent] = useState(false);
  const [footerHeight, setFooterHeight] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);
  const replyRef = useRef<TextInputInstance>(null);
  const headerRef = useRef<HostInstance>(null);
  const lastAiRef = useRef<HostInstance>(null);
  /** 되묻기가 와서 아래 막대 입력칸에 커서를 둘 차례 (잠김이 풀리면) */
  const focusReplyRef = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  /** 새 응답이 오면 그 턴의 내 말 말풍선을 보이는 영역 맨 위에 둔다 (45.2): 턴마다의 위치와 스크롤 크기 */
  const scrollPlan = useRef({
    turnsTop: 0,
    turnYs: new Map<number, number>(),
    /** 턴 안에서 AI 응답이 시작하는 자리 (큰 글자, 45.2) */
    replyOffsets: new Map<number, number>(),
    viewport: 0,
    contentHeight: 0,
    pendingTurn: null as number | null,
    /** 마지막으로 맞춘 턴. 키보드로 보이는 높이가 바뀌면 다시 맞춘다(사용자가 끌거나 대화 안을 누르면 잊는다) */
    placedTurn: null as number | null,
    /** 마지막으로 맞출 때 내용이 짧아 끝에서 멈췄다. 내용이 더 그려지거나(새 턴의 나머지, 큰 글자의 알림 줄) 막대가 커져
     * 아래 여백이 늘면 맞춘 턴을 다시 맞춘다 (AX5 talk-two-left: 새 턴이 다 그려지기 전 크기로 잘려 그 턴이 막대 밑에 남았다) */
    clamped: false,
  });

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

  /**
   * 시트를 닫은 뒤 설정 탭의 몸 정보 화면으로 (design-v3 50.3 적용 뒤, 47.5 **몸 정보 화면 열기**).
   * 시트 바로 밑이 이미 몸 정보 화면이면 닫기만 한다 (같은 화면을 또 쌓으면 밑의 화면이 떠나며 알림 줄을 지운다).
   * 설정의 몸 정보 칸과 같게: ① none이면 ① 시트부터, agreed·outdated면 몸 정보 화면 (48.1, decisions 362행)
   */
  function closeToBodyProfile() {
    const routes = navigation.getState()?.routes ?? [];
    const under = routes.at(-2)?.name;
    router.back();
    if (tab === "settings" && under === "body-profile") return;
    goToTab("settings");
    router.push(
      bodyConsent?.storage.status === "none"
        ? storageConsentHref("entry")
        : BODY_PROFILE_PATH,
    );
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
    // 몸 정보 줄만: 몸 정보 화면 하루 기준 묶음 아래 완료 알림 줄 (design-v3 50.3)
    if (target.tab === "bodyProfile") setBodyStandardNotice(target.notice);
    // 바뀐 식단·장보기·설정을 서버에서 다시 읽는다. 위젯·알림 예약도 다시 읽은 식단으로 바뀐다 (16.8, F2-25 3번)
    await queryClient.invalidateQueries();
    if (target.tab === "bodyProfile") {
      closeToBodyProfile();
      return;
    }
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
   * 대화 중이었으면 묻지 않고 닫는다 (design-v3 45.8 "묻지 않는 때").
   */
  function openRecipeDraft(draft: RecipeDraft): boolean {
    if (hasUnsavedRecipeForm()) return false;
    writeAssistantDraft("");
    requestRecipeDraft(draft);
    allowClose();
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
  const { phase, applyState, applying, conversation, proposal } = session;
  const waiting = phase.kind === "waiting";
  const keyboard = useKeyboardOverlap(conversation !== null);
  const lines = proposal?.lines ?? [];
  const lastReply = conversation?.turns.at(-1)?.reply ?? null;
  const allowClose = useStopTalkGuard({
    active: conversation !== null && canContinue(conversation) && !applying,
    hasLines: lastReply !== null && replyHasLines(lastReply),
  });

  // 시트 높이 (v2 16.2, 45.2, 47.3-2, decisions 365행): 결과 전에만 중간·크게 두 단계. 한 문장 결과(할 일 목록·할 수 없는 것만·
  // 답·알아듣지 못함), ② 내용, 대화 모양이 되면 크게 하나가 되고, 시트를 닫을 때까지(이 화면이 새로 그려질 때까지) 되돌리지 않는다.
  // AI 실패 줄과 AI 꺼짐·동의 필요 문구(failed)는 결과가 아니라 켜지 않는다.
  // 되돌리지 않는 이유: react-native-screens 4.30.1은 단계 배열을 두 단계로 돌리면 고른 단계가 순번으로 남아 중간으로 내려간다
  const [largeOnly, setLargeOnly] = useState(false);
  if (
    !largeOnly &&
    (phase.kind === "result" ||
      phase.kind === "bodyAiConsent" ||
      conversation !== null)
  ) {
    setLargeOnly(true);
  }
  const sheetDetents = largeOnly
    ? TALK_CONVERSATION_DETENTS
    : TALK_SHEET_OPTIONS.sheetAllowedDetents;

  // 한 문장 일: 결과가 오면 키보드가 내려가고 VoiceOver 포커스가 결과 머리로 간다 (16.3, 16.10)
  useEffect(() => {
    if (phase.kind !== "result" || conversation !== null) return;
    Keyboard.dismiss();
    if (headerRef.current !== null) {
      AccessibilityInfo.sendAccessibilityEvent(headerRef.current, "focus");
    }
  }, [phase, conversation]);

  // 대화: 응답이 오면 입력칸이 비고, 되묻기면 커서가 남고(키보드 그대로, 큰 글자는 내려감) 할 일 목록·답·사유면 키보드가 내려간다.
  // VoiceOver 포커스는 되묻기·답이면 그 AI 말풍선, 결과 영역이 있으면 그 머리 (45.5, 45.11)
  const turnCount = conversation?.turns.length ?? 0;
  // 글자 배율은 응답이 온 그때의 값만 본다 (배율이 바뀐다고 입력칸을 다시 비우지 않게)
  const largeTextRef = useRef(largeText);
  largeTextRef.current = largeText;
  // biome-ignore lint/correctness/useExhaustiveDependencies: 응답이 올 때(턴 수·마지막 응답)만 돈다. scrollToPendingTurn은 ref만 읽는다
  useEffect(() => {
    if (turnCount === 0 || lastReply === null) return;
    replyRef.current?.clear();
    setReply("");
    scrollPlan.current.pendingTurn = turnCount - 1;
    // 새 턴의 배치 소식이 이 효과보다 먼저 왔으면 여기서 맞춘다 (아니면 배치 소식이 올 때)
    scrollToPendingTurn();
    // 큰 글자(배율 1.5 이상)에서는 되묻기가 와도 키보드를 올리지 않는다 (올라와 있으면 내린다). 입력칸을 누르면 올라온다
    // (45.2 3번, decisions 364행: 키보드가 있으면 말 영역이 좁아 되묻기가 다 보이지 않는다)
    if (lastReply.kind === "clarification" && !largeTextRef.current) {
      focusReplyRef.current = true;
    } else {
      Keyboard.dismiss();
    }
    const target = headerRef.current ?? lastAiRef.current;
    if (target !== null) {
      AccessibilityInfo.sendAccessibilityEvent(target, "focus");
    }
  }, [turnCount, lastReply]);

  // 기다리는 동안 입력칸은 잠겨(editable false) 포커스를 잃는다. 되묻기가 오고 잠김이 풀린 뒤에 커서를 둔다
  // biome-ignore lint/correctness/useExhaustiveDependencies: 잠김이 먼저 풀리고 턴이 나중에 올 수도 있어 턴 수가 바뀔 때도 본다
  useEffect(() => {
    if (waiting || !focusReplyRef.current) return;
    focusReplyRef.current = false;
    const frame = requestAnimationFrame(() => replyRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [waiting, turnCount]);

  // 대화가 시작되면 보낸 첫 문장은 말풍선이 되고, 남겨 두던 입력칸 글은 비운다 (45.2 1번)
  const started = conversation !== null;
  useEffect(() => {
    if (!started) return;
    writeAssistantDraft("");
    setText("");
  }, [started]);

  // 끝남 판이 되면 쓰던 글은 사라진다 (45.5)
  const closed = conversation?.closed ?? null;
  useEffect(() => {
    if (closed !== null) setReply("");
  }, [closed]);

  function send() {
    setSent(true);
    void session.send(text);
  }

  /** 새 대화로 (45.7): 시트는 닫히지 않고 처음 엶 모양(기준 줄, 빈 입력칸에 커서, 받아쓰기 도움말)으로 */
  function newConversation() {
    session.endTalk();
    writeAssistantDraft("");
    setText("");
    setReply("");
    setSent(false);
    scrollPlan.current.turnYs.clear();
    scrollPlan.current.replyOffsets.clear();
    scrollPlan.current.pendingTurn = null;
    scrollPlan.current.placedTurn = null;
    // 첫 문장 입력칸은 다시 그려진 뒤에 커서를 놓는다
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  /** 할 수 없는 것의 화면 안내 단추 (v2 16.12): 묻지 않고 닫고, 대화가 열려 있었으면 끝낸다 (45.8 "묻지 않는 때") */
  function goToScreen(screen: keyof typeof TAB_PATHS) {
    allowClose();
    router.back();
    goToTab(screen);
  }

  /** 몸 정보 사유·② 거절 안내의 **몸 정보 화면 열기** (47.5): 묻지 않고 닫고(대화는 시트가 사라질 때 끝낸다) 몸 정보 화면으로 */
  function openBodyProfile() {
    allowClose();
    closeToBodyProfile();
  }

  /**
   * 적용 (50.3): 경고가 있는 하루 기준 줄을 넣었으면 먼저 경고창 (시트를 그대로 둔 채 뜬다, v2 1.12의 예외).
   * **적용**이면 보내고 **취소**면 아무 일도 없다
   */
  function applyWithWarning() {
    const warned = includedLines(lines, session.choices)
      .filter(isStandardLine)
      .flatMap((line) => {
        const standard = standardOf(line);
        return standard === null ? [] : standardWarningTexts(standard);
      });
    if (warned.length === 0) {
      session.apply();
      return;
    }
    Alert.alert(
      WARNING_APPLY_TITLE,
      `${warned.join("\n")}\n\n${WARNING_APPLY_ADVICE}`,
      [
        { text: WARNING_APPLY_CANCEL, style: "cancel" },
        { text: WARNING_APPLY_OK, isPreferred: true, onPress: session.apply },
      ],
    );
  }

  function scrollToPendingTurn() {
    const plan = scrollPlan.current;
    if (plan.pendingTurn === null) return;
    const y = plan.turnYs.get(plan.pendingTurn);
    if (y === undefined) return;
    // 큰 글자에서는 내 말이 아니라 AI 응답의 시작을 맨 위에 둔다 (45.2, 말 영역이 좁아 내 말만 보였다).
    // 응답 자리가 아직 안 왔으면 기다린다 (배치 소식의 순서는 정해져 있지 않다)
    const reply = largeText ? plan.replyOffsets.get(plan.pendingTurn) : 0;
    if (reply === undefined) return;
    plan.placedTurn = plan.pendingTurn;
    plan.pendingTurn = null;
    // 내용 위 안쪽 여백(머리 아래 16) + 주고받은 말의 자리 + 그 턴의 자리
    const target = space.md + plan.turnsTop + y + reply;
    // 내용이 짧아 거기까지 못 가면 끝에서 멈춘다 (v2 1.6). 끝은 네이티브 스크롤이 자기 크기로 자른다.
    // 여기 값은 끝에서 멈췄는지(내용이 더 그려지면 다시 맞출지)만 가린다
    plan.clamped = target > Math.max(0, plan.contentHeight - plan.viewport);
    scrollRef.current?.scrollTo({ y: target, animated: true });
  }

  /** 맞춘 턴을 다시 맞춘다 (사용자가 끌거나 대화 안을 눌렀으면 placedTurn이 없어 하지 않는다) */
  function replacePlacedTurn() {
    const plan = scrollPlan.current;
    if (plan.placedTurn === null || plan.pendingTurn !== null) return;
    // 새 턴이 그려졌는데 그 턴을 맞출 차례(pendingTurn)가 아직 안 정해졌으면 옛 턴으로 돌아가지 않는다
    if (plan.placedTurn !== turnCount - 1) return;
    plan.pendingTurn = plan.placedTurn;
    scrollToPendingTurn();
  }

  const length = textLength(text);
  const today = viewed?.today ?? "";
  const format = useLineFormat(
    [
      ...lines,
      ...(conversation?.turns ?? []).flatMap((turn) =>
        turn.reply.kind === "proposal" ? turn.reply.proposal.lines : [],
      ),
    ],
    today,
  );

  function renderResult(shown: AssistantProposal) {
    return (
      <AssistantResult
        proposal={shown}
        choices={session.choices}
        applyState={applyState}
        format={format}
        onToggle={session.toggle}
        onChoose={session.choose}
        onGoToScreen={goToScreen}
        onOpenBodyProfile={openBodyProfile}
        headerRef={headerRef}
      />
    );
  }

  const applyProps = {
    includedCount: includedLines(lines, session.choices).length,
    unchosenCount: unchosenCount(lines, session.choices),
    applyState,
    onCancel: () => router.back(),
    onApply: applyWithWarning,
  };

  const basis =
    viewed === null ? null : (
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.basis, { color: colors.inkMuted }]}
      >
        {`${formatWeekLabel(
          daysBetween(weekStartOf(viewed.today), viewed.weekStart) / 7,
        )} · ${formatWeekRange(viewed.weekStart, viewed.today)} 기준`}
      </Text>
    );

  const replyLength = textLength(reply);
  const countLine =
    replyLength > MAX_TEXT_LENGTH ? (
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.countText, { color: colors.warn }]}
      >
        {tooLongNotice(replyLength)}
      </Text>
    ) : replyLength > COUNT_FROM ? (
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.countText, { color: colors.inkMuted }]}
      >
        {countNotice(replyLength)}
      </Text>
    ) : null;

  /** 아래 막대 ① 자리: 한 번에 하나, 진행 > 실패 > 글자 수 > 남은 횟수 (45.4) */
  function barNotice() {
    if (conversation === null) return null;
    if (phase.kind === "waiting") {
      return <NoticeLine kind="progress" text={waitingText(phase)} />;
    }
    if (phase.kind === "failed") {
      return <NoticeLine kind="failure" text={phase.text} />;
    }
    if (phase.kind === "draftBlocked") {
      return <NoticeLine kind="failure" text={RECIPE_DRAFT_BLOCKED} />;
    }
    if (phase.kind === "bodyNotice") {
      // ② 거절·① 없음 안내 (47.5): 알림 줄 오른쪽 끝 글자 버튼, 큰 글자면 스크롤 끝에서 문구 아래 줄
      return (
        <View testID="talk-body-notice">
          <NoticeLine
            kind="notice"
            text={phase.text}
            action={{ label: OPEN_BODY_PROFILE, onPress: openBodyProfile }}
            actionBelow={largeText}
          />
        </View>
      );
    }
    if (conversation.closed === null && countLine !== null) return countLine;
    const remaining = remainingTurnsNotice(conversation);
    return remaining === null ? null : (
      <NoticeLine kind="notice" text={remaining} />
    );
  }

  /** ① 알림의 종류 (큰 글자에서 스크롤 끝 알림 줄이 새로 생겼는지 가른다) */
  function barNoticeKey(): string | null {
    if (conversation === null) return null;
    if (phase.kind === "waiting") return "waiting";
    if (phase.kind === "failed") return `failed:${phase.text}`;
    if (phase.kind === "draftBlocked") return "draftBlocked";
    if (phase.kind === "bodyNotice") return `body:${phase.text}`;
    if (conversation.closed === null && countLine !== null) return "count";
    return remainingTurnsNotice(conversation) === null ? null : "remaining";
  }

  const largeNotice = largeText ? barNotice() : null;
  const largeNoticeKey = largeText ? barNoticeKey() : null;

  /** 끝난 대화의 알림 줄 글 (45.5 끝남 판, 45.7 (가)) */
  function endedText(closedBy: "limit" | "elsewhere"): string {
    return closedBy === "limit"
      ? TURN_LIMIT_REACHED
      : CONVERSATION_ENDED_ELSEWHERE;
  }

  /**
   * 큰 글자에서 스크롤 끝에 두는 끝난 대화의 알림 줄 (45.4 "큰 글자", 45.7): (가)·45.5 끝남 판의 알림,
   * (나)의 알림(글자 버튼 **새 대화로**는 문구 아래 줄). 막대에는 누르는 것만 남는다.
   */
  function endedNotice() {
    if (!largeText || conversation === null) return null;
    if (conversation.closed !== null) {
      return (
        <View testID="talk-ended-notice">
          <NoticeLine kind="notice" text={endedText(conversation.closed)} />
        </View>
      );
    }
    if (conversation.limitReached) {
      return (
        <NoticeLine
          kind="notice"
          text={TURN_LIMIT_WITH_LINES}
          action={{ label: NEW_CONVERSATION, onPress: newConversation }}
          actionBelow
        />
      );
    }
    return null;
  }

  const largeEnded = endedNotice();
  // 다른 기기에서 끝난 것(45.5)은 응답 없이 혼자 생긴다: 보이게 끝까지 스크롤. 10번째 응답과 함께 생긴 것은 응답 시작에 맞춘 자리 그대로 (45.4)
  const largeEndedAlone =
    conversation !== null &&
    conversation.closed !== null &&
    conversation.closed !== "limit";

  /** 아래 막대 ② 자리: 입력칸, 끝남 판, 10번째가 할 일 목록이면 알림 줄 (45.4, 45.5, 45.7) */
  function barMain() {
    if (conversation === null) return null;
    if (conversation.closed !== null) {
      return (
        <TalkEndedPanel
          text={largeText ? null : endedText(conversation.closed)}
          onNewConversation={newConversation}
        />
      );
    }
    if (conversation.limitReached) {
      // 큰 글자: 알림 줄과 새 대화로는 스크롤 끝으로, 막대에는 ③만 (45.7 (나))
      if (largeText) return null;
      return (
        <NoticeLine
          kind="notice"
          text={TURN_LIMIT_WITH_LINES}
          action={{ label: NEW_CONVERSATION, onPress: newConversation }}
        />
      );
    }
    return (
      <AssistantInput
        // ② 동의 내용에서 돌아오면 보낸 글이 그대로 있다 (47.3-2)
        defaultValue={reply}
        placeholder={CONTINUE_PLACEHOLDER}
        accessibilityLabel={CONTINUE_PLACEHOLDER}
        maxLines={largeText ? 1 : 5}
        onChangeText={setReply}
        onSend={() => void session.send(reply)}
        sendable={canSend(reply) && viewed !== null}
        waiting={waiting}
        locked={applying}
        inputRef={replyRef}
        testID="talk-input"
        keepKeyboardOnSend
      />
    );
  }

  const lastTurn = conversation?.turns.at(-1);
  const applyPart =
    conversation !== null &&
    conversation.closed === null &&
    lines.length > 0 &&
    !keyboard.visible &&
    !waiting ? (
      <AssistantApplyControls
        {...applyProps}
        onResend={() => {
          if (lastTurn !== undefined)
            void session.send(lastTurn.userText, true);
        }}
        conversation={{
          canResend: canContinue(conversation),
          onNewConversation: newConversation,
        }}
      />
    ) : null;

  const footer =
    conversation !== null ? (
      <TalkBottomBar
        notice={largeText ? null : barNotice()}
        applyPart={applyPart}
        keyboard={keyboard}
      >
        {barMain()}
      </TalkBottomBar>
    ) : lines.length > 0 ? (
      // 아래 안전 영역은 이 막대 자리의 실제 값으로 둔다. useSafeAreaInsets는 시트 밖(탭 화면)의 값이라
      // 탭 바·대화 막대 높이만큼 막대가 떠 있었다 (심바 Duo, 16.7)
      <SafeAreaView
        edges={["bottom"]}
        style={{ backgroundColor: colors.surface }}
      >
        <AssistantApplyBar {...applyProps} onResend={send} />
      </SafeAreaView>
    ) : null;

  // ② 몸 정보 AI 전송 동의가 필요함: 같은 시트의 내용이 ② 동의로 바뀐다 (47.3-2, 50.2). 아래 막대는 없다
  if (phase.kind === "bodyAiConsent") {
    const resendText = phase.text;
    // 시트 높이는 크게 한 단계 (47.3-2 "시트 높이", 50.12): 한 문장 일의 중간이었으면 크게로 올라간다.
    // 원래 모양으로 돌아와도 크게 하나 그대로다 (largeOnly는 시트를 닫을 때까지 꺼지지 않는다, decisions 365행)
    return (
      <>
        <Stack.Screen options={{ sheetAllowedDetents: sheetDetents }} />
        <BodyAiConsentContent
          onAgreed={() => session.resendAfterBodyAiConsent(resendText)}
          onDeclined={session.declineBodyAiConsent}
          onStorageConsentMissing={session.bodyStorageConsentMissing}
          onAiRejected={session.rejectByAiAccess}
          onClosed={session.leaveBodyAiConsent}
        />
      </>
    );
  }

  // 시트의 배치는 react-native-screens의 formSheet 방식을 따른다: 시트 안 직접 자식은 [머리, 스크롤] 둘이고
  // (머리는 collapsable={false}로 납작해지지 않게, sheet-header.tsx), 스크롤의 크기는 시트가 "시트 높이 − 머리 높이"로 맞춘다.
  // 적용 막대·아래 막대는 그 뒤에 오는 셋째 자식으로 시트 아래 끝에 겹쳐 놓고(styles.footer), 스크롤은 그 높이만큼 아래 여백을 둔다.
  // 겹쳐 놓는 이유: react-native-screens는 시트 크기가 바뀔 때 그때 있던 스크롤만 "시트 높이 − 머리 높이"로 늘린다
  // (RNSScreen applyFrameCorrectionForDescendantScrollView). 막대를 흐름 배치로 두면 스크롤 끝이 상황마다 달랐다:
  // 되묻기로 크게가 되면 막대 밑까지(F3-26), ② 동의 내용을 거쳐 스크롤이 새로 생기면 막대 위까지(F3-31, 50.13).
  // 막대를 겹쳐 두면 Yoga의 스크롤도 시트 아래 끝까지라 늘리든 안 늘리든 같고, 여백 "막대 높이 + 24"가 늘 맞다.
  // (react-native-screens의 unstable_sheetFooter는 iOS에서 자리를 잡지 않아 쓰지 않는다.)
  // 감싸는 View를 두면 시트 스크롤 보정이 스크롤을 시트 맨 위로 늘려 손잡이·제목과 겹치거나(납작해질 때),
  // 스크롤이 0 높이가 되어 결과가 잘렸다(납작하지 않을 때) (16.2, 심바 Duo)
  return (
    <>
      {/* 적용하는 동안에는 아래로 쓸어 닫지 못한다 (16.8, 1.12). 시트 바탕 surface (33.2-1) */}
      {/* 결과·② 내용·대화 모양이 된 뒤 높이 단계는 크게 하나: 시트가 크게로 올라가고 중간으로 내릴 수 없다.
          새 대화로·② 뒤 한 문장 일 모양으로 돌아와도 시트를 닫을 때까지 크게 하나 그대로다 (45.2 "시트 높이", decisions 365행) */}
      <Stack.Screen
        options={{
          gestureEnabled: !applying,
          contentStyle: { backgroundColor: colors.surface },
          sheetAllowedDetents: sheetDetents,
        }}
      />
      <SheetHeader
        title={SHEET_TITLE}
        scrolled={scrolled}
        trailing={<SheetCloseButton disabled={applying} />}
        testID="assistant-sheet-header"
      />
      <ScrollView
        ref={scrollRef}
        testID="assistant-sheet"
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          // 끝까지 내렸을 때 마지막 내용과 막대 위 구분선 사이 24 (45.2 5번, 50.14). 스크롤은 막대 밑(시트 아래 끝)까지라
          // 막대 높이를 더한다. 대화의 아래 막대는 키보드가 올라오면 키보드 높이까지 막대 높이에 든다
          footer === null ? null : { paddingBottom: space.lg + footerHeight },
        ]}
        keyboardShouldPersistTaps="handled"
        // 대화의 아래 막대가 키보드 위에 붙으므로(그 높이가 아래 여백) 스크롤이 키보드를 따로 비키지 않는다
        automaticallyAdjustKeyboardInsets={conversation === null}
        // 스크롤 영역을 아래로 끌면 키보드가 내려간다 (45.2, iOS 메시지와 같은 동작)
        keyboardDismissMode={conversation === null ? "none" : "on-drag"}
        scrollEventThrottle={16}
        onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 0)}
        onScrollBeginDrag={() => {
          scrollPlan.current.placedTurn = null;
        }}
        // 사람이 대화 안을 누르면(바뀌는 칸 보기·접기, 줄 체크, 외식·스킵) 맞춘 턴을 잊는다. 그 뒤 내용 크기가 바뀌어도
        // 스크롤 자리를 그대로 둔다 (45.2 "맞추는 때": 누른 버튼은 제자리, 펼친 줄이 아래로 늘어난다)
        onTouchStart={() => {
          scrollPlan.current.placedTurn = null;
        }}
        onLayout={(event) => {
          const plan = scrollPlan.current;
          plan.viewport = event.nativeEvent.layout.height;
          replacePlacedTurn();
        }}
        onContentSizeChange={(_width, height) => {
          const plan = scrollPlan.current;
          plan.contentHeight = height;
          if (plan.clamped) replacePlacedTurn();
          scrollToPendingTurn();
        }}
      >
        <View
          style={[styles.column, { maxWidth: layout.readableMax * fontScale }]}
        >
          {basis}
          {conversation === null ? (
            <>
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
                <Text
                  lineBreakStrategyIOS="hangul-word"
                  style={[styles.count, { color: colors.warn }]}
                >
                  {tooLongNotice(length)}
                </Text>
              ) : length > COUNT_FROM ? (
                <Text
                  lineBreakStrategyIOS="hangul-word"
                  style={[styles.count, { color: colors.inkMuted }]}
                >
                  {countNotice(length)}
                </Text>
              ) : null}
              {phase.kind === "waiting" && (
                <View style={styles.notice}>
                  <NoticeLine
                    kind="progress"
                    text={waitingText(phase)}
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
                <Text
                  lineBreakStrategyIOS="hangul-word"
                  style={[styles.help, { color: colors.inkMuted }]}
                >
                  {DICTATION_HELP}
                </Text>
              )}
              {phase.kind === "draftBlocked" && (
                <View style={styles.result}>
                  <NoticeLine kind="failure" text={RECIPE_DRAFT_BLOCKED} />
                </View>
              )}
              {proposal !== null && (
                <View style={styles.result}>{renderResult(proposal)}</View>
              )}
              {phase.kind === "bodyNotice" && (
                <View style={styles.result}>
                  <BodyNoticeResult
                    text={phase.text}
                    onOpenBodyProfile={openBodyProfile}
                  />
                </View>
              )}
            </>
          ) : (
            <>
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[styles.history, { color: colors.inkMuted }]}
              >
                {HISTORY_NOTICE}
              </Text>
              <View
                style={styles.turns}
                onLayout={(event) => {
                  scrollPlan.current.turnsTop = event.nativeEvent.layout.y;
                }}
              >
                <TalkTurns
                  turns={conversation.turns}
                  format={format}
                  renderLastResult={renderResult}
                  lastAiRef={lastAiRef}
                  onTurnLayout={(index, y) => {
                    scrollPlan.current.turnYs.set(index, y);
                    scrollToPendingTurn();
                  }}
                  onReplyOffset={(index, offset) => {
                    scrollPlan.current.replyOffsets.set(index, offset);
                    scrollToPendingTurn();
                  }}
                />
              </View>
              {/* 큰 글자: ① 알림 줄은 아래 막대가 아니라 스크롤 영역 맨 끝 (45.4 "큰 글자").
                  새로 생기면 보이게 끝까지 스크롤한다. 새 응답과 함께 온 것이면 응답 시작으로 맞추는 쪽이 이긴다 (45.2) */}
              {largeText && largeNotice !== null && (
                <View
                  key={largeNoticeKey}
                  style={styles.endNotice}
                  onLayout={() => {
                    // 남은 횟수 알림은 새 응답과 함께만 생긴다: 응답 시작에 맞춘 자리를 그대로 둔다
                    if (largeNoticeKey === "remaining") return;
                    scrollRef.current?.scrollToEnd({ animated: true });
                  }}
                >
                  {largeNotice}
                </View>
              )}
              {largeEnded !== null && (
                <View
                  style={styles.endNotice}
                  onLayout={() => {
                    if (largeEndedAlone) {
                      scrollRef.current?.scrollToEnd({ animated: true });
                    }
                  }}
                >
                  {largeEnded}
                </View>
              )}
            </>
          )}
        </View>
      </ScrollView>
      {footer !== null && (
        <View
          style={styles.footer}
          onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
        >
          {footer}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  // 적용 막대·아래 막대: 스크롤 위에 겹쳐 시트 아래 끝 (위 return의 설명)
  footer: { position: "absolute", left: 0, right: 0, bottom: 0 },
  // 내용 첫 줄은 머리 아래 16 (33.2-1)
  content: {
    paddingHorizontal: space.md,
    paddingTop: space.md,
    paddingBottom: space.lg,
  },
  column: { width: "100%", alignSelf: "center" },
  basis: { ...font.footnote, textAlign: "center" },
  history: { ...font.footnote, textAlign: "center", marginTop: space.xxs },
  turns: { marginTop: space.md },
  input: { marginTop: space.xs },
  count: { ...font.footnote, marginTop: space.xs },
  countText: { ...font.footnote },
  notice: { marginTop: space.xs },
  // 큰 글자의 ① 알림 줄: 마지막 응답·결과 영역 아래 16 (45.4 "큰 글자")
  endNotice: { marginTop: space.md },
  help: { ...font.footnote, marginTop: space.xs },
  result: { marginTop: space.lg },
});
