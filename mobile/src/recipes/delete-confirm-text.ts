/**
 * 레시피 삭제 확인 경고창의 글자 (design-v3 36.2). 숫자는 서버 값(지금 값, 삭제 뒤 값)을 그대로 쓴다. 앱이 계산하지 않는다.
 */
import type { HidePreview } from "../../../domain/daily-combos.ts";
import { formatNumber } from "../plan/plan-format";
import { OBJECT, TOPIC, withParticle } from "../text/korean-particle";

export type DeleteConfirmText = {
  title: string;
  message: string;
  confirm: string;
};

const UNSAVED = "저장하지 않은 고친 내용은 사라집니다.";

/**
 * - preview가 null이면 조합 수를 읽지 못한 것: 숫자 문장 없이 앞 두 문장만
 * - 삭제하면 0이 되면(지금은 0이 아님) 제목·본문·단추가 강한 경고로 바뀐다 (막지 않는다)
 * - dirty면 끝에 "저장하지 않은 고친 내용은 사라집니다."
 */
export function deleteConfirmText(
  name: string,
  preview: HidePreview | null,
  dirty: boolean,
): DeleteConfirmText {
  const tail = dirty ? [UNSAVED] : [];
  if (preview !== null && preview.current > 0 && preview.afterHide === 0) {
    return {
      title: "삭제하면 하루 기준을 맞출 수 없게 됩니다",
      message: [
        `${withParticle(name, OBJECT)} 삭제하면 하루 기준을 맞출 수 있는 하루 조합이 ${formatNumber(preview.current)}가지에서 0가지가 됩니다.`,
        "새로 짜면 모든 날이 기준을 벗어난 채 가장 가까운 메뉴로 채워집니다.",
        "휴지통으로 옮겨지고 되살릴 수 있습니다.",
        ...tail,
      ].join(" "),
      confirm: "그래도 삭제",
    };
  }
  const base = [
    `${withParticle(name, TOPIC)} 휴지통으로 옮겨지고, 휴지통에서 되살릴 수 있습니다.`,
    "이미 식단에 들어간 끼니는 그대로 남습니다.",
  ];
  return {
    title: "레시피를 삭제할까요?",
    message: [...base, ...comboSentence(preview), ...tail].join(" "),
    confirm: "삭제",
  };
}

function comboSentence(preview: HidePreview | null): string[] {
  if (preview === null) return [];
  if (preview.current === 0)
    return ["지금도 하루 기준을 맞출 수 있는 조합이 없습니다."];
  if (preview.afterHide === preview.current)
    return ["하루 기준을 맞출 수 있는 하루 조합 수는 그대로입니다."];
  return [
    `삭제하면 하루 기준을 맞출 수 있는 하루 조합이 ${formatNumber(preview.current)}가지에서 ${formatNumber(preview.afterHide)}가지로 줄어듭니다.`,
  ];
}
