/**
 * 사진으로 채우기의 재료 줄마다 남는 결과와 그 결과가 그릴 알림 줄 (docs/design-v3/30-photo-nutrition.md 60.4·60.5·60.8).
 * 알림 줄이 사라지는 때는 상태를 지우지 않고 지금 줄 값과 비교해 정한다 (15.3 "재료로 계산" 결과 줄과 같은 규칙):
 * - 1번 완료 줄·되돌리기: 네 칸·출처가 채운 값 그대로이고 단위가 그대로일 때만
 * - 2번 기준 줄·읽은 값: 단위가 그대로일 때만 (네 칸을 손으로 고쳐도 남는다)
 * - 단위를 바꾼 뒤 알림: 네 칸이 채운 값 그대로일 때만
 * - 읽지 못함·실패: 그 묶음의 칸이 그때 그대로일 때만
 * 화면을 떠나면 상태가 함께 사라지고, 다시 사진으로 채우면 새 결과로 바뀐다 (부르는 쪽).
 */
import type { IngredientUnit } from "../../../domain/ingredient.ts";
import type { PhotoNutritionResult } from "../../../domain/photo-nutrition.ts";
import type { LineDraft, NutritionDraft } from "../recipes/recipe-draft";
import { formatBasis, formatNutritionNumber } from "../recipes/recipe-format";
import type { NoticeKind } from "../ui/notice-line";
import {
  CAMERA_DENIED,
  convertedLine,
  FILLED,
  NO_CAMERA,
  notConvertibleLine,
  PARTIAL,
  PHOTO_AI_DISABLED,
  PHOTO_FAILED,
  PHOTO_OFFLINE,
  PHOTO_SOURCE,
  PHOTO_UNSUPPORTED,
  readValuesLine,
  sameBasisLine,
  sameCountLine,
  UNREADABLE,
  unitChangedLine,
} from "./photo-fill-messages";

type PhotoRead = Extract<PhotoNutritionResult, { ok: true }>;

/** 사진 전 값 (되돌리기) */
export type BeforePhoto = Pick<
  LineDraft,
  "nutrition" | "nutritionSource" | "aiNutrition"
>;

export type LinePhoto =
  | {
      kind: "filled";
      before: BeforePhoto;
      nutrition: NutritionDraft;
      unit: IngredientUnit;
      basisLine: string;
      readLine: string;
    }
  | {
      kind: "failed";
      notice: Extract<NoticeKind, "notice" | "failure">;
      text: string;
      readLine: string | null;
      /** 실패 때의 줄. 칸을 고치면 사라진다 */
      at: string;
    }
  | { kind: "camera"; reason: "denied" | "no_camera" };

export type PhotoNotice = {
  key: string;
  kind: NoticeKind;
  text: string;
  /** 알림 줄 아래 4의 footnote inkMuted (읽은 값) */
  detail?: string;
  action?: "undo" | "settings";
};

/** 칸에 넣는 숫자: 소수 둘째 자리까지, 끝의 0을 뗀다. 칸 값이라 천 단위 쉼표는 넣지 않는다 (60.4) */
export function fieldValue(value: number): string {
  return String(Number(value.toFixed(2)));
}

function nutritionDraftOf(values: {
  kcal: number;
  proteinG: number;
  carbG: number;
  fatG: number;
}): NutritionDraft {
  return {
    kcal: fieldValue(values.kcal),
    proteinG: fieldValue(values.proteinG),
    carbG: fieldValue(values.carbG),
    fatG: fieldValue(values.fatG),
  };
}

function sameNutrition(a: NutritionDraft, b: NutritionDraft): boolean {
  return (
    a.kcal === b.kcal &&
    a.proteinG === b.proteinG &&
    a.carbG === b.carbG &&
    a.fatG === b.fatG
  );
}

/** 실패 줄이 사라지는 기준: 그 묶음의 칸 값 (화면 상태 칸은 뺀다) */
export function lineFingerprint(line: LineDraft): string {
  return JSON.stringify([
    line.choice,
    line.amount,
    line.coupangQuery,
    line.newName,
    line.category,
    line.unit,
    line.nutrition,
    line.nutritionSource,
  ]);
}

function basisLineOf(
  result: Extract<PhotoRead, { conversion: "same" | "converted" }>,
  basis: string,
): string {
  const label = result.label.text;
  if (result.conversion === "converted") return convertedLine(label, basis);
  // 같은 기준: 무게·부피(100 g → g)는 한 문장, 낱개(1스쿱 → 스쿱)는 두 문장 (60.4 기준 줄)
  return result.ingredientBasis.unit === "g" ||
    result.ingredientBasis.unit === "ml"
    ? sameBasisLine(label)
    : sameCountLine(label, basis);
}

export type FillOutcome =
  | { kind: "fill"; patch: Partial<LineDraft>; state: LinePhoto }
  | { kind: "failed"; state: LinePhoto };

/** 서버의 읽음 결과 → 폼에 채울 값과 남길 상태 (60.4) 또는 채우지 않음 (60.5) */
export function outcomeOfRead(
  result: PhotoRead,
  line: LineDraft,
  unit: IngredientUnit,
): FillOutcome {
  const basis = formatBasis(unit);
  if (result.result === "partial") {
    return {
      kind: "failed",
      state: failedState(
        "notice",
        PARTIAL,
        line,
        readValuesLine(result.read, formatNutritionNumber),
      ),
    };
  }
  const readLine = readValuesLine(result.read, formatNutritionNumber) ?? "";
  if (result.conversion === "not_convertible") {
    return {
      kind: "failed",
      state: failedState(
        "notice",
        notConvertibleLine(result.label.text, basis, result.fillableUnit),
        line,
        readLine,
      ),
    };
  }
  const nutrition = nutritionDraftOf(result.values);
  return {
    kind: "fill",
    // AI 초안의 "AI가 추정한 값입니다" 줄은 사라진다 (포장지에서 읽은 값이 되었다, 60.4)
    patch: { nutrition, nutritionSource: PHOTO_SOURCE, aiNutrition: undefined },
    state: {
      kind: "filled",
      before: {
        nutrition: line.nutrition,
        nutritionSource: line.nutritionSource,
        aiNutrition: line.aiNutrition,
      },
      nutrition,
      unit,
      basisLine: basisLineOf(result, basis),
      readLine,
    },
  };
}

export type FailureReason =
  | "unreadable"
  | "photo_unsupported"
  | "ai_failed"
  | "ai_disabled"
  | "offline";

const FAILURE: Record<
  FailureReason,
  { notice: "notice" | "failure"; text: string }
> = {
  unreadable: { notice: "notice", text: UNREADABLE },
  photo_unsupported: { notice: "notice", text: PHOTO_UNSUPPORTED },
  offline: { notice: "failure", text: PHOTO_OFFLINE },
  ai_failed: { notice: "failure", text: PHOTO_FAILED },
  ai_disabled: { notice: "failure", text: PHOTO_AI_DISABLED },
};

export function failedState(
  notice: "notice" | "failure",
  text: string,
  line: LineDraft,
  readLine: string | null = null,
): LinePhoto {
  return { kind: "failed", notice, text, readLine, at: lineFingerprint(line) };
}

export function failureState(
  reason: FailureReason,
  line: LineDraft,
): LinePhoto {
  const { notice, text } = FAILURE[reason];
  return failedState(notice, text, line);
}

/** 지금 줄 값으로 보이는 알림 줄들 (60.4·60.5·60.8) */
export function photoNotices(
  state: LinePhoto | undefined,
  line: LineDraft,
): PhotoNotice[] {
  if (state === undefined) return [];
  if (state.kind === "camera") {
    return state.reason === "denied"
      ? [
          {
            key: "camera",
            kind: "notice",
            text: CAMERA_DENIED,
            action: "settings",
          },
        ]
      : [{ key: "camera", kind: "notice", text: NO_CAMERA }];
  }
  if (state.kind === "failed") {
    if (lineFingerprint(line) !== state.at) return [];
    return [
      {
        key: "failed",
        kind: state.notice,
        text: state.text,
        detail: state.readLine ?? undefined,
      },
    ];
  }
  const filledAsIs = sameNutrition(line.nutrition, state.nutrition);
  if (line.unit !== state.unit) {
    if (!filledAsIs || line.unit === "" || line.unit === "none") return [];
    return [
      {
        key: "unit",
        kind: "notice",
        text: unitChangedLine(formatBasis(state.unit), formatBasis(line.unit)),
      },
    ];
  }
  const notices: PhotoNotice[] = [];
  if (filledAsIs && line.nutritionSource === PHOTO_SOURCE) {
    notices.push({ key: "filled", kind: "done", text: FILLED, action: "undo" });
  }
  notices.push({
    key: "basis",
    kind: "notice",
    text: state.basisLine,
    detail: state.readLine,
  });
  return notices;
}

/** 되돌리기: 네 칸·출처·AI 추정 줄을 사진 전으로 (60.4) */
export function undoPatch(state: LinePhoto): Partial<LineDraft> | null {
  if (state.kind !== "filled") return null;
  return { ...state.before };
}
