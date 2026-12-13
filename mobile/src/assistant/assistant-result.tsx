import { Fragment, type Ref } from "react";
import { type HostInstance, StyleSheet, Text, View } from "react-native";
import type {
  AssistantProposal,
  AssistantProposalNote,
} from "../../../domain/assistant-action.ts";
import { font, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { useSheetGroupColors } from "../ui/sheet-group-colors";
import { AssistantAnswer } from "./assistant-answer";
import { hasOutOfRangeGoal, isStandardLine } from "./assistant-body-format";
import {
  type LineFormatContext,
  lineContent,
  type OutKind,
} from "./assistant-line-format";
import { AssistantLineRow } from "./assistant-line-row";
import {
  NEW_INGREDIENT_LOCKED,
  NOTES_HEADER,
  REGENERATE_LOCKED,
  RESULT_HEADER,
  SETTINGS_LINES_FOOTER,
} from "./assistant-messages";
import { AssistantNoteRow } from "./assistant-note-row";
import { reasonMessage } from "./assistant-reasons";
import {
  type Choices,
  hasOutKindChoice,
  isLockedOut,
} from "./assistant-selection";
import { isSettingsLine } from "./assistant-settings-format";
import type { ApplyState } from "./use-assistant-session";

type AssistantResultProps = {
  proposal: AssistantProposal;
  choices: Choices;
  applyState: ApplyState;
  format: LineFormatContext;
  onToggle: (lineId: string) => void;
  onChoose: (lineId: string, kind: OutKind) => void;
  onGoToScreen: (screen: NonNullable<AssistantProposalNote["screen"]>) => void;
  /** 몸 정보 사유의 **몸 정보 화면 열기** (design-v3 50.4) */
  onOpenBodyProfile: () => void;
  /** 결과가 오면 VoiceOver 포커스를 옮길 머리 (16.10) */
  headerRef: Ref<HostInstance>;
};

/** 줄도 사유도 답도 없을 때 보이는 한 칸 (16.4 "줄도 사유도 없으면") */
const NOT_UNDERSTOOD_NOTE: AssistantProposalNote = {
  reason: "not_understood",
  date: null,
  slot: null,
  weekStart: null,
  ingredientId: null,
  quote: null,
  screen: null,
  candidates: null,
  fieldErrors: null,
};

/**
 * 결과 영역 (docs/design-v2.md 16.4, 18.3): 답 → **이렇게 바꿀까요?**와 줄 묶음 → **할 수 없는 것** 묶음.
 * 줄은 서버가 준 순서이고 칸 사이에 구분선(체크 뒤 이름 시작점부터)이 있다. 묶음 사이 24.
 */
export function AssistantResult({
  proposal,
  choices,
  applyState,
  format,
  onToggle,
  onChoose,
  onGoToScreen,
  onOpenBodyProfile,
  headerRef,
}: AssistantResultProps) {
  const colors = useColors();
  // 시트 안 묶음 바탕: 밝은 화면 canvas, 어두운 화면 surfaceMuted (design-v3 33.2-1, 45.1)
  const group = useSheetGroupColors().group;
  const { lines, answer } = proposal;
  const notes =
    lines.length === 0 && proposal.notes.length === 0 && answer === null
      ? [NOT_UNDERSTOOD_NOTE]
      : proposal.notes;
  const applying = applyState.kind === "applying";
  const outOfRangeGoal = hasOutOfRangeGoal(proposal.notes);
  const rejectionOf = (
    lineId: string,
    subject: Parameters<typeof reasonMessage>[1],
  ) => {
    if (applyState.kind !== "rejected") return null;
    const reason = applyState.byLine[lineId];
    // 적용 거절의 칸 오류는 목록 사유의 fieldErrors와 같은 문구 표(48.3·49.3)로 그린다 (design-v3 50.3)
    const fieldErrors = applyState.errorsByLine[lineId];
    return reason === undefined
      ? null
      : reasonMessage(
          reason,
          fieldErrors === undefined ? subject : { ...subject, fieldErrors },
          format.today,
        );
  };
  const separator = (
    <View style={[styles.separator, { backgroundColor: colors.line }]} />
  );

  return (
    <View style={styles.result}>
      {answer !== null && (
        <AssistantAnswer
          answer={answer}
          withLines={lines.length > 0}
          headerRef={headerRef}
        />
      )}
      {lines.length > 0 && (
        <View>
          <Text
            lineBreakStrategyIOS="hangul-word"
            ref={answer === null ? headerRef : undefined}
            accessibilityRole="header"
            style={[styles.header, { color: colors.ink }]}
          >
            {RESULT_HEADER}
          </Text>
          <View style={[styles.group, { backgroundColor: group }]}>
            {lines.map((line, index) => {
              const choice = choices[line.id] ?? {
                included: false,
                kind: null,
              };
              const action = line.preview.action;
              return (
                <Fragment key={line.id}>
                  {index > 0 && separator}
                  <AssistantLineRow
                    content={lineContent(
                      line,
                      choice.kind,
                      format,
                      outOfRangeGoal,
                    )}
                    choice={choice}
                    hasKindChoice={hasOutKindChoice(line)}
                    lockedNotice={
                      !isLockedOut(lines, choices, line.id)
                        ? null
                        : line.dependsOnLineId === undefined
                          ? REGENERATE_LOCKED
                          : NEW_INGREDIENT_LOCKED
                    }
                    disabled={applying}
                    rejection={rejectionOf(line.id, {
                      date: "date" in action ? action.date : null,
                      slot: "slot" in action ? action.slot : null,
                      weekStart:
                        "weekStart" in action ? action.weekStart : null,
                      // 새 재료 줄의 거절 앞자리 (design-v3 57.4)
                      quote:
                        action.type === "create_ingredient"
                          ? action.name
                          : null,
                      actionType: action.type,
                      goalKind:
                        action.type === "save_body_profile"
                          ? (action.input.goalKind ?? null)
                          : null,
                    })}
                    onToggle={() => onToggle(line.id)}
                    onChoose={(kind) => onChoose(line.id, kind)}
                  />
                </Fragment>
              );
            })}
          </View>
          {/* 설정 줄·하루 기준 줄이 하나라도 있으면 줄 묶음 꼬리말 (18.1, 5.1 안내 상자와 같은 뜻, design-v3 50.1) */}
          {lines.some(
            (line) => isSettingsLine(line) || isStandardLine(line),
          ) && (
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.footer, { color: colors.inkMuted }]}
            >
              {SETTINGS_LINES_FOOTER}
            </Text>
          )}
        </View>
      )}
      {notes.length > 0 && (
        <View>
          <Text
            lineBreakStrategyIOS="hangul-word"
            ref={lines.length === 0 && answer === null ? headerRef : undefined}
            accessibilityRole="header"
            style={[styles.header, { color: colors.ink }]}
          >
            {NOTES_HEADER}
          </Text>
          <View style={[styles.group, { backgroundColor: group }]}>
            {notes.map((note, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 사유는 서버가 준 순서 그대로이고 바뀌지 않는다
              <Fragment key={index}>
                {index > 0 && (
                  <View
                    style={[
                      styles.noteSeparator,
                      { backgroundColor: colors.line },
                    ]}
                  />
                )}
                <AssistantNoteRow
                  note={note}
                  today={format.today}
                  onGoToScreen={onGoToScreen}
                  onOpenBodyProfile={onOpenBodyProfile}
                />
              </Fragment>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  result: { gap: space.lg },
  header: { ...font.headline, marginBottom: space.xs },
  group: { borderRadius: radius.group, overflow: "hidden" },
  // 앞에 체크가 있는 칸은 이름 시작점부터 긋는다 (1.6): 좌우 16 + 체크 24 + 12
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: space.md + size.check + space.sm,
  },
  // 묶음 꼬리말 (1.7): 묶음 아래 8, 좌우는 묶음 안 글자와 같은 16
  footer: {
    ...font.footnote,
    marginTop: space.xs,
    paddingHorizontal: space.md,
  },
  noteSeparator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
});
