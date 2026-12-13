import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";
import type {
  AssistantProposal,
  AssistantProposalLine,
} from "../../../domain/assistant-action.ts";
import type { RecipeDraft } from "../../../domain/recipe-draft.ts";
import { SHEET_AI_DISABLED, SHEET_CONSENT_REQUIRED } from "../ai/ai-messages";
import { useAuth } from "../auth/auth-context";
import { useBodyConsent } from "../body-profile/use-body-consent";
import { PLAN_WRITE_KEY, whenNoPlanWrite } from "../plan/plan-refresh";
import { haptic, timeout } from "../theme/tokens";
import { useViewedWeek } from "../viewed-week/viewed-week-context";
import { applyHapticOf } from "./assistant-apply-target";
import { hasOutOfRangeGoal, hiddenBodyLineIds } from "./assistant-body-format";
import {
  BODY_AI_DECLINED,
  BODY_CONSENT_REQUIRED,
} from "./assistant-body-messages";
import type { OutKind } from "./assistant-line-format";
import {
  AI_FAILED,
  MAX_TEXT_LENGTH,
  SLOW_AFTER_MS,
  TEXT_TOO_LONG,
  TOO_MANY_STEPS,
} from "./assistant-messages";
import { applyProposal, requestProposal } from "./assistant-requests";
import {
  applyRequestOf,
  type Choices,
  chooseKind,
  includedLines,
  initialChoices,
  toggleLine,
} from "./assistant-selection";
import { aiBubbleLabel, TURN_STILL_RUNNING } from "./conversation-messages";
import { continueConversation, endConversation } from "./conversation-requests";
import {
  canContinue,
  startConversation,
  type TalkConversation,
  type TurnReply,
  withReply,
} from "./talk-conversation";
import { newTalkKey } from "./talk-key";
import { retryWhileInProgress } from "./turn-retry";

export type SessionPhase =
  | { kind: "idle" }
  | { kind: "waiting"; slow: boolean; link: boolean }
  | { kind: "failed"; text: string }
  /** 레시피 초안을 열지 않음: 레시피 탭에 저장하지 않은 폼이 있다 (19.2). 결과 영역에 실패 알림 줄 */
  | { kind: "draftBlocked" }
  | { kind: "result"; proposal: AssistantProposal }
  /** ② 몸 정보 AI 전송 동의가 필요함 (design-v3 50.2, 47.3-2): 시트 내용이 ② 동의로 바뀐다. text는 다시 보낼 말 */
  | { kind: "bodyAiConsent"; text: string }
  /** ② 거절·① 없음 안내 (47.5): 대화면 아래 막대 ① 자리, 한 문장 일이면 할 수 없는 것 묶음. **몸 정보 화면 열기** */
  | { kind: "bodyNotice"; text: string };

export type ApplyState =
  | { kind: "idle" }
  | { kind: "applying" }
  /** 서버가 줄을 거절해 아무것도 저장하지 않음 (16.8). byLine: 화면의 줄 id → 사유 */
  | {
      kind: "rejected";
      byLine: Record<string, string>;
      /** 몸 정보 저장·몸무게 기록 줄의 invalid_input에 온 칸 오류 (api-v3 8.14 "적용 거절의 칸 오류", design-v3 50.3). 없으면 칸 자체가 없다 */
      errorsByLine: Record<string, { field: string; code: string }[]>;
      changed: boolean;
      /** 하루 기준 줄이 recommendation_changed (design-v3 50.3). changed가 함께 있으면 그 안내가 이긴다 */
      standardChanged: boolean;
    }
  | { kind: "failed" }
  /** 대화가 끝나 적용하지 않음 (design-v3 45.6 conversation_ended·not_found) */
  | { kind: "ended" };

/** 글자 수 (앞뒤 빈칸을 뗀 뒤, 이모지도 한 글자. api-v2 10.8) */
export function textLength(text: string): number {
  return [...text.trim()].length;
}

/** 쓰는 중에 꺼지거나 동의가 필요해짐 (14.6) */
function aiRejectionText(
  reason: "ai_disabled" | "ai_consent_required",
): string {
  return reason === "ai_disabled" ? SHEET_AI_DISABLED : SHEET_CONSENT_REQUIRED;
}

export function canSend(text: string): boolean {
  const length = textLength(text);
  return length > 0 && length <= MAX_TEXT_LENGTH;
}

type SessionOptions = {
  /** 서버가 레시피 초안을 돌려줌 (19.2). 열지 못하면(저장하지 않은 폼이 있음) false */
  onRecipeDraft: (draft: RecipeDraft) => boolean;
  /** 적용 성공: 적용한 줄과 서버가 저장한 줄 수 */
  onApplied: (lines: AssistantProposalLine[], applied: number) => Promise<void>;
};

/** 대화의 마지막 응답이 할 일 목록·답·사유면 그 목록 (적용할 수 있는 것은 늘 마지막 것 하나, design-v3 45.3) */
function lastProposalOf(
  conversation: TalkConversation | null,
): AssistantProposal | null {
  const last = conversation?.turns.at(-1)?.reply;
  return last?.kind === "proposal" ? last.proposal : null;
}

/**
 * 확인 시트 한 번의 대화 (docs/design-v2.md 16.3~16.8): 보내기·그만두기·결과·줄 고르기·적용.
 * 응답이 되묻기면 같은 시트 안에서 대화로 이어진다 (design-v3 45장): 이어 말하기, 10번, 끝남, 새 대화로.
 * 결과는 시트를 닫으면 남지 않는다 (16.2). 입력칸의 글은 시트 밖(assistant-draft.ts)에 남는다.
 */
export function useAssistantSession({
  onRecipeDraft,
  onApplied,
}: SessionOptions) {
  const queryClient = useQueryClient();
  const { refreshMe } = useAuth();
  const { viewed } = useViewedWeek();
  // 몸 정보 입구를 보이는 사람이면 몸 정보 줄을 그릴 줄 안다고 알린다 (design-v3 50.0)
  const bodyInfo = (useBodyConsent()?.storage.version ?? null) !== null;
  const [phase, setPhase] = useState<SessionPhase>({ kind: "idle" });
  const [conversation, setConversation] = useState<TalkConversation | null>(
    null,
  );
  const [choices, setChoices] = useState<Choices>({});
  const [applyState, setApplyState] = useState<ApplyState>({ kind: "idle" });
  const requestRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  /** 보낼 말 하나의 키: 같은 글을 다시 보내는 동안 같은 키, 응답을 받으면 버린다 (api-v3 8.4, design-v3 45.5) */
  const keyRef = useRef<{ text: string; key: string } | null>(null);
  // 지금 보이는 한 문장 일 목록을 받은 요청의 Idempotency-Key. 적용 본문의 requestKey (api-v3 19.4, F3-70 7번)
  const proposalKeyRef = useRef<string | null>(null);
  /** 시트가 사라질 때 서버에 끝낸다고 알릴 열린 대화 (그만두기, 10번째 할 일 목록에서 닫기, 레시피 초안, 45.7·45.8) */
  const openConversationRef = useRef<number | null>(null);
  openConversationRef.current =
    conversation !== null && conversation.closed === null
      ? conversation.id
      : null;
  /** 적용과 함께 서버가 대화를 끝냈다 (applied): 시트가 사라질 때 다시 알리지 않는다 */
  const appliedRef = useRef(false);

  function stopWaiting() {
    requestRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    clearTimeout(slowTimerRef.current);
  }

  // 시트를 닫으면 기다리기를 멈춘다. 늦게 온 결과는 버린다 (16.3, design-v3 45.8).
  // 열린 대화가 남아 있으면 끝낸다고 알린다 (결과를 기다리지 않음, 실패해도 문구 없음)
  useEffect(
    () => () => {
      requestRef.current += 1;
      abortRef.current?.abort();
      clearTimeout(slowTimerRef.current);
      if (openConversationRef.current !== null && !appliedRef.current) {
        endConversation(openConversationRef.current);
      }
    },
    [],
  );

  function keyFor(text: string, fresh: boolean): string {
    if (!fresh && keyRef.current?.text === text) return keyRef.current.key;
    const key = newTalkKey();
    keyRef.current = { text, key };
    return key;
  }

  function fail(text: string) {
    setPhase({ kind: "failed", text });
    haptic.error();
  }

  /** 몸 정보 저장 줄과 겹치는 몸무게 기록 줄은 그리지도 보내지도 세지도 않는다 (design-v3 50.5 관찰 3) */
  function withoutHiddenLines(proposal: AssistantProposal): AssistantProposal {
    const hidden = hiddenBodyLineIds(proposal.lines, viewed?.today ?? "");
    return hidden.size === 0
      ? proposal
      : {
          ...proposal,
          lines: proposal.lines.filter((line) => !hidden.has(line.id)),
        };
  }

  function showProposal(proposal: AssistantProposal) {
    setChoices(
      initialChoices(proposal.lines, hasOutOfRangeGoal(proposal.notes)),
    );
    setPhase({ kind: "result", proposal });
    AccessibilityInfo.announceForAccessibility(
      `할 일 ${proposal.lines.length}줄, 할 수 없는 것 ${proposal.notes.length}개`,
    );
    if (proposal.answer !== null) {
      AccessibilityInfo.announceForAccessibility(proposal.answer);
    }
  }

  function rejectByAiAccess(reason: "ai_disabled" | "ai_consent_required") {
    // 그사이 심바가 껐거나 동의가 필요해짐 (14.6): 입력은 칸에 남고, 상태를 다시 읽어 막대를 고친다
    void refreshMe();
    fail(aiRejectionText(reason));
  }

  function startWaiting(text: string): AbortController {
    stopWaiting();
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase({
      kind: "waiting",
      slow: false,
      link: /https?:\/\//.test(text),
    });
    setApplyState({ kind: "idle" });
    AccessibilityInfo.announceForAccessibility("알아듣는 중");
    slowTimerRef.current = setTimeout(() => {
      setPhase((current) =>
        current.kind === "waiting" ? { ...current, slow: true } : current,
      );
    }, SLOW_AFTER_MS);
    return controller;
  }

  function doneWaiting() {
    clearTimeout(slowTimerRef.current);
    abortRef.current = null;
  }

  /** 첫 문장 (v2 16.3). 되묻기가 오면 대화가 시작된다 (design-v3 45.2) */
  async function sendFirst(text: string, key: string) {
    if (viewed === null) return;
    const id = requestRef.current + 1;
    const controller = startWaiting(text);
    const result = await requestProposal({
      text,
      viewedWeek: viewed.weekStart,
      selectedDay: viewed.day,
      idempotencyKey: key,
      signal: controller.signal,
      bodyInfo,
    });
    if (id !== requestRef.current) return;
    doneWaiting();

    if (result.kind === "success") {
      keyRef.current = null;
      proposalKeyRef.current = key;
      const body = result.body;
      if ("clarification" in body) {
        setConversation(
          startConversation(
            text,
            body.clarification.question,
            body.conversation,
          ),
        );
        setPhase({ kind: "idle" });
        // 진동 없음 (45.11)
        AccessibilityInfo.announceForAccessibility(
          aiBubbleLabel(body.clarification.question),
        );
        return;
      }
      if ("recipeDraft" in body) {
        // 진동 없음 (저장이 아니다, 19.2)
        setPhase(
          onRecipeDraft(body.recipeDraft)
            ? { kind: "idle" }
            : { kind: "draftBlocked" },
        );
        return;
      }
      showProposal(withoutHiddenLines(body.proposal));
      return;
    }
    if (result.kind === "rejected") {
      switch (result.body.reason) {
        case "body_ai_consent_required":
          // 키는 버리지 않는다: 동의 뒤 같은 말을 같은 키로 다시 보낸다 (50.2). 턴으로 세지 않는다
          setPhase({ kind: "bodyAiConsent", text });
          return;
        case "ai_disabled":
        case "ai_consent_required":
          rejectByAiAccess(result.body.reason);
          return;
        case "too_many_steps":
          fail(TOO_MANY_STEPS);
          return;
        case "invalid_input":
        case "payload_too_large":
          fail(TEXT_TOO_LONG);
          return;
        default:
          fail(AI_FAILED);
          return;
      }
    }
    fail(AI_FAILED);
  }

  /** 이어 말하기 (design-v3 45.5). turn_in_progress면 같은 키로 2초마다, 60초 안에서 다시 보낸다 */
  async function sendInConversation(
    current: TalkConversation,
    text: string,
    key: string,
  ) {
    if (viewed === null) return;
    const id = requestRef.current + 1;
    const controller = startWaiting(text);
    const outcome = await retryWhileInProgress(
      (timeoutMs) =>
        continueConversation({
          conversationId: current.id,
          text,
          viewedWeek: viewed.weekStart,
          selectedDay: viewed.day,
          idempotencyKey: key,
          timeoutMs,
          signal: controller.signal,
          bodyInfo,
        }),
      (result) =>
        result.kind === "rejected" && result.body.reason === "turn_in_progress",
      {
        budgetMs: timeout.assistant,
        intervalMs: timeout.turnRetry,
        signal: controller.signal,
      },
    );
    if (id !== requestRef.current || outcome.kind === "stopped") return;
    doneWaiting();
    if (outcome.kind === "expired") {
      fail(TURN_STILL_RUNNING);
      return;
    }
    const result = outcome.result;

    if (result.kind === "success") {
      keyRef.current = null;
      const body = result.body;
      if ("recipeDraft" in body) {
        // 폼으로 가면 시트가 닫히며 대화가 끝난다 (45.3, 시트가 사라질 때 end). 열지 못하면 대화는 그대로이고
        // 같은 글을 다시 보내면 같은 키라 서버가 저장된 초안을 다시 준다 (45.5)
        setPhase(
          onRecipeDraft(body.recipeDraft)
            ? { kind: "idle" }
            : { kind: "draftBlocked" },
        );
        return;
      }
      const reply: TurnReply =
        "clarification" in body
          ? { kind: "clarification", text: body.clarification.question }
          : { kind: "proposal", proposal: withoutHiddenLines(body.proposal) };
      setConversation(withReply(current, text, reply, body.conversation));
      if (reply.kind === "clarification") {
        setPhase({ kind: "idle" });
        AccessibilityInfo.announceForAccessibility(aiBubbleLabel(reply.text));
        return;
      }
      showProposal(reply.proposal);
      return;
    }
    if (result.kind === "rejected") {
      switch (result.body.reason) {
        case "conversation_ended":
        case "not_found":
        case "conversation_turn_limit":
          // 끝남 판 (45.5, 45.7): 입력한 글은 사라진다
          keyRef.current = null;
          setConversation({
            ...current,
            closed:
              result.body.reason === "conversation_turn_limit"
                ? "limit"
                : "elsewhere",
          });
          setPhase({ kind: "idle" });
          haptic.error();
          return;
        case "body_ai_consent_required":
          // 같은 대화, 같은 키로 다시 보낸다 (50.2). 대화는 열린 채
          setPhase({ kind: "bodyAiConsent", text });
          return;
        case "ai_disabled":
        case "ai_consent_required":
          rejectByAiAccess(result.body.reason);
          return;
        case "too_many_steps":
          fail(TOO_MANY_STEPS);
          return;
        case "invalid_input":
        case "payload_too_large":
          fail(TEXT_TOO_LONG);
          return;
        default:
          fail(AI_FAILED);
          return;
      }
    }
    fail(AI_FAILED);
  }

  /**
   * 보낸다. 대화 중이면 이어 말하기다. fresh: 같은 글이어도 새 키 (적용 거절 뒤 "다시 보내기"는 한 턴을 새로 쓴다, 45.6)
   */
  async function send(text: string, fresh = false) {
    if (!canSend(text) || viewed === null) return;
    if (conversation === null) {
      await sendFirst(text, keyFor(text, fresh));
      return;
    }
    if (!canContinue(conversation)) return;
    await sendInConversation(conversation, text, keyFor(text, fresh));
  }

  function stop() {
    stopWaiting();
    setPhase({ kind: "idle" });
  }

  /**
   * 대화를 끝낸다 (그만두기, 새 대화로, 화면 안내 단추, 45.7·45.8). 아직 열린 대화면 서버에 알린다(기다리지 않음).
   * 기다리던 응답은 버린다. 시트는 처음 엶 모양으로 돌아간다.
   */
  function endTalk() {
    if (conversation !== null && conversation.closed === null) {
      endConversation(conversation.id);
    }
    stopWaiting();
    keyRef.current = null;
    setConversation(null);
    setPhase({ kind: "idle" });
    setChoices({});
    setApplyState({ kind: "idle" });
  }

  const proposal =
    conversation === null
      ? phase.kind === "result"
        ? phase.proposal
        : null
      : lastProposalOf(conversation);
  const lines = proposal?.lines ?? [];
  const conversationId = conversation?.id ?? null;

  const apply = useMutation({
    mutationKey: PLAN_WRITE_KEY,
    mutationFn: async () => {
      const request = applyRequestOf(lines, choices);
      const picked = includedLines(lines, choices);
      const result = await applyProposal(
        request.lines,
        conversationId,
        conversationId === null ? proposalKeyRef.current : null,
      );
      return { result, request, picked };
    },
    onMutate: () => setApplyState({ kind: "applying" }),
    onSuccess: async ({ result, request, picked }) => {
      if (result.kind === "success") {
        appliedRef.current = true;
        await onApplied(picked, result.body.applied);
        // 결과가 화면에 보이는 순간 한 번 (16.8): 간식이 함께 바뀌거나 기준을 못 맞추는 날이 생기면 warning
        if (applyHapticOf(picked) === "warning") {
          haptic.warning();
        } else {
          haptic.success();
        }
        return;
      }
      if (result.kind === "rejected") {
        const body = result.body;
        if (
          body.reason === "conversation_ended" ||
          body.reason === "not_found"
        ) {
          // 대화가 끝나 적용하지 않음 (45.6). 아무것도 저장되지 않았다
          setApplyState({ kind: "ended" });
          haptic.error();
          return;
        }
        if (body.reason !== "rejected") {
          // 적용 전에 서버가 막음: 아무것도 저장되지 않았다 (14.6)
          setApplyState({ kind: "idle" });
          rejectByAiAccess(body.reason);
          return;
        }
        const byLine: Record<string, string> = {};
        const errorsByLine: Record<string, { field: string; code: string }[]> =
          {};
        for (const rejection of body.rejected) {
          const lineId = request.lineIds[rejection.index];
          if (lineId === undefined) continue;
          byLine[lineId] = rejection.reason;
          if (rejection.errors?.length) errorsByLine[lineId] = rejection.errors;
        }
        setApplyState({
          kind: "rejected",
          byLine,
          errorsByLine,
          changed: body.rejected.some(
            (rejection) => rejection.reason === "changed_since_proposal",
          ),
          standardChanged: body.rejected.some(
            (rejection) => rejection.reason === "recommendation_changed",
          ),
        });
        haptic.error();
        return;
      }
      setApplyState({ kind: "failed" });
      haptic.error();
    },
    onError: () => {
      setApplyState({ kind: "failed" });
      haptic.error();
    },
  });

  return {
    phase,
    conversation,
    /** 적용할 수 있는 할 일 목록 (한 문장 일의 결과, 또는 대화의 마지막 응답) */
    proposal,
    choices,
    applyState,
    applying: applyState.kind === "applying",
    send,
    stop,
    endTalk,
    /** ② 동의 성공 (50.2): 원래 모양으로 돌아와 같은 말을 같은 자리·같은 키로 다시 보낸다 */
    resendAfterBodyAiConsent: (text: string) => {
      setPhase({ kind: "idle" });
      void send(text);
    },
    /** ② 동의하지 않음·닫기 (47.5): 원래 모양으로 돌아와 ② 거절 안내 */
    declineBodyAiConsent: () => {
      keyRef.current = null;
      setPhase({ kind: "bodyNotice", text: BODY_AI_DECLINED });
    },
    /** ② 동의 문구가 옛것 (업데이트 경고창, 47.1): 원래 모양으로만 돌아온다 */
    leaveBodyAiConsent: () => {
      keyRef.current = null;
      setPhase({ kind: "idle" });
    },
    /** ② 동의 중 그사이 ①을 거둠 (47.3-2): 원래 모양으로 돌아와 ① 안내 */
    bodyStorageConsentMissing: () => {
      keyRef.current = null;
      setPhase({ kind: "bodyNotice", text: BODY_CONSENT_REQUIRED });
    },
    /** ② 동의 중 AI가 꺼졌거나 AI 동의가 필요해짐 (47.3-2 → 45.5 표) */
    rejectByAiAccess,
    toggle: (lineId: string) =>
      setChoices((current) => toggleLine(lines, current, lineId)),
    choose: (lineId: string, kind: OutKind) =>
      setChoices((current) => chooseKind(current, lineId, kind)),
    apply: () => whenNoPlanWrite(queryClient, () => apply.mutate()),
  };
}
