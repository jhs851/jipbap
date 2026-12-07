import type { AssistantProposalNote } from "../../../domain/assistant-action.ts";
import { GO_TO_SETTINGS, OPEN_BODY_PROFILE } from "./assistant-body-messages";
import { bodyReasonAction } from "./assistant-body-reasons";
import { SCREEN_HINTS } from "./assistant-messages";
import { AssistantNoteLine } from "./assistant-note-line";
import { noteText } from "./assistant-note-text";

type AssistantNoteRowProps = {
  note: AssistantProposalNote;
  today: string;
  /** out_of_scope의 화면 안내 단추 (16.12-1): 시트를 닫고 그 탭으로 */
  onGoToScreen: (screen: NonNullable<AssistantProposalNote["screen"]>) => void;
  /** 몸 정보 사유의 **몸 정보 화면 열기** (design-v3 50.4, 47.5) */
  onOpenBodyProfile: () => void;
};

/**
 * 할 수 없는 것 한 칸 (docs/design-v2.md 16.4). 단추가 붙는 사유:
 * - out_of_scope·no_recipe_steps: 화면 안내 (16.12-1, 22.2)
 * - 몸 정보 사유 (design-v3 50.4): ① 없음·몸 정보 없음·몸무게 없음은 **몸 정보 화면 열기**, 나이 밖은 **설정 화면으로 가기**
 */
export function AssistantNoteRow({
  note,
  today,
  onGoToScreen,
  onOpenBodyProfile,
}: AssistantNoteRowProps) {
  const hint = note.screen === null ? null : SCREEN_HINTS[note.screen];
  const body = bodyReasonAction(note.reason);
  const action =
    body === "body_profile"
      ? { label: OPEN_BODY_PROFILE, onPress: onOpenBodyProfile }
      : body === "settings"
        ? { label: GO_TO_SETTINGS, onPress: () => onGoToScreen("settings") }
        : (note.reason === "out_of_scope" ||
              note.reason === "no_recipe_steps") &&
            note.screen !== null &&
            hint !== null
          ? {
              label: hint.button,
              onPress: () => {
                if (note.screen !== null) onGoToScreen(note.screen);
              },
            }
          : null;
  return <AssistantNoteLine text={noteText(note, today)} action={action} />;
}
