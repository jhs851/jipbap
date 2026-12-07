import type { AssistantProposalNote } from "../../../domain/assistant-action.ts";
import {
  OUT_OF_SCOPE,
  OUT_OF_SCOPE_NO_SCREEN,
  SCREEN_HINTS,
} from "./assistant-messages";
import { reasonMessage } from "./assistant-reasons";

/**
 * 할 수 없는 것 한 칸의 문구 (docs/design-v2.md 16.6, 16.12-1). out_of_scope는 화면 안내 문장이 붙는다.
 * 결과 영역의 칸(assistant-note-row)과 대화의 지난 할 일 칸(design-v3 45.3)이 함께 쓴다.
 */
export function noteText(note: AssistantProposalNote, today: string): string {
  if (note.reason !== "out_of_scope") {
    return reasonMessage(note.reason, note, today);
  }
  const hint = note.screen === null ? null : SCREEN_HINTS[note.screen];
  return [
    note.quote === null ? OUT_OF_SCOPE : `"${note.quote}": ${OUT_OF_SCOPE}`,
    hint === null ? OUT_OF_SCOPE_NO_SCREEN : hint.sentence,
  ].join(" ");
}
