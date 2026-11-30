import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";
import type {
  AssistantProposal,
  AssistantProposalLine,
} from "../../../domain/assistant-action.ts";
import type { RecipeDraft } from "../../../domain/recipe-draft.ts";
import { useAiLock } from "../ai-lock/ai-lock-context";
import { RELOCKED_SHEET_NOTICE } from "../ai-lock/ai-lock-messages";
import { PLAN_WRITE_KEY, whenNoPlanWrite } from "../plan/plan-refresh";
import { haptic } from "../theme/tokens";
import { useViewedWeek } from "../viewed-week/viewed-week-context";
import { applyHapticOf } from "./assistant-apply-target";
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

export type SessionPhase =
  | { kind: "idle" }
  | { kind: "waiting"; slow: boolean; link: boolean }
  | { kind: "failed"; text: string }
  /** 레시피 초안을 열지 않음: 레시피 탭에 저장하지 않은 폼이 있다 (19.2). 결과 영역에 실패 알림 줄 */
  | { kind: "draftBlocked" }
  | { kind: "result"; proposal: AssistantProposal };

export type ApplyState =
  | { kind: "idle" }
  | { kind: "applying" }
  /** 서버가 줄을 거절해 아무것도 저장하지 않음 (16.8). byLine: 화면의 줄 id → 사유 */
  | { kind: "rejected"; byLine: Record<string, string>; changed: boolean }
  | { kind: "failed" };

/** 글자 수 (앞뒤 빈칸을 뗀 뒤, 이모지도 한 글자. api-v2 10.8) */
export function textLength(text: string): number {
  return [...text.trim()].length;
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

/**
 * 확인 시트 한 번의 대화 (docs/design-v2.md 16.3~16.8): 보내기·그만두기·결과·줄 고르기·적용.
 * 결과는 시트를 닫으면 남지 않는다 (16.2). 입력칸의 글은 시트 밖(assistant-draft.ts)에 남는다.
 */
export function useAssistantSession({
  onRecipeDraft,
  onApplied,
}: SessionOptions) {
  const queryClient = useQueryClient();
  const lock = useAiLock();
  const { viewed } = useViewedWeek();
  const [phase, setPhase] = useState<SessionPhase>({ kind: "idle" });
  const [choices, setChoices] = useState<Choices>({});
  const [applyState, setApplyState] = useState<ApplyState>({ kind: "idle" });
  const requestRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  function stopWaiting() {
    requestRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    clearTimeout(slowTimerRef.current);
  }

  // 시트를 닫으면 기다리기를 멈춘다. 늦게 온 결과는 버린다 (16.3)
  useEffect(
    () => () => {
      requestRef.current += 1;
      abortRef.current?.abort();
      clearTimeout(slowTimerRef.current);
    },
    [],
  );

  function fail(text: string) {
    setPhase({ kind: "failed", text });
    haptic.error();
  }

  async function send(text: string) {
    const unlockKey = lock.unlockKey;
    if (!canSend(text) || viewed === null || unlockKey === null) return;
    stopWaiting();
    const id = requestRef.current;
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

    const result = await requestProposal({
      text,
      viewedWeek: viewed.weekStart,
      selectedDay: viewed.day,
      unlockKey,
      signal: controller.signal,
    });
    if (id !== requestRef.current) return;
    clearTimeout(slowTimerRef.current);
    abortRef.current = null;

    if (result.kind === "success") {
      const body = result.body;
      if ("recipeDraft" in body) {
        // 진동 없음 (저장이 아니다, 19.2)
        setPhase(
          onRecipeDraft(body.recipeDraft)
            ? { kind: "idle" }
            : { kind: "draftBlocked" },
        );
        return;
      }
      const { proposal } = body;
      setChoices(initialChoices(proposal.lines));
      setPhase({ kind: "result", proposal });
      AccessibilityInfo.announceForAccessibility(
        `할 일 ${proposal.lines.length}줄, 할 수 없는 것 ${proposal.notes.length}개`,
      );
      if (proposal.answer !== null) {
        AccessibilityInfo.announceForAccessibility(proposal.answer);
      }
      return;
    }
    if (result.kind === "rejected") {
      switch (result.body.reason) {
        case "ai_locked":
          lock.relock();
          fail(RELOCKED_SHEET_NOTICE);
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

  function stop() {
    stopWaiting();
    setPhase({ kind: "idle" });
  }

  const lines = phase.kind === "result" ? phase.proposal.lines : [];

  const apply = useMutation({
    mutationKey: PLAN_WRITE_KEY,
    mutationFn: async () => {
      const request = applyRequestOf(lines, choices);
      const picked = includedLines(lines, choices);
      const result = await applyProposal(request.lines, lock.unlockKey ?? "");
      return { result, request, picked };
    },
    onMutate: () => setApplyState({ kind: "applying" }),
    onSuccess: async ({ result, request, picked }) => {
      if (result.kind === "success") {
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
        if (result.body.reason === "ai_locked") {
          lock.relock();
          setApplyState({ kind: "idle" });
          fail(RELOCKED_SHEET_NOTICE);
          return;
        }
        const byLine: Record<string, string> = {};
        for (const rejection of result.body.rejected) {
          const lineId = request.lineIds[rejection.index];
          if (lineId !== undefined) byLine[lineId] = rejection.reason;
        }
        setApplyState({
          kind: "rejected",
          byLine,
          changed: result.body.rejected.some(
            (rejection) => rejection.reason === "changed_since_proposal",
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
    choices,
    applyState,
    applying: applyState.kind === "applying",
    send,
    stop,
    toggle: (lineId: string) =>
      setChoices((current) => toggleLine(lines, current, lineId)),
    choose: (lineId: string, kind: OutKind) =>
      setChoices((current) => chooseKind(current, lineId, kind)),
    apply: () => whenNoPlanWrite(queryClient, () => apply.mutate()),
  };
}
