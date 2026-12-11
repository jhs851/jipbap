import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { RecipeFormIngredient } from "../../../domain/recipe-pool-view.ts";
import { haptic } from "../theme/tokens";
import {
  lineName,
  NEW_INGREDIENT,
  type RecipeDraft,
  toFormInput,
} from "./recipe-draft";
import { type RecipeFormErrors, toFormErrors } from "./recipe-errors";
import { estimateNutrition } from "./recipe-requests";

const CALC_FAILED = "계산하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
const CALC_KEY = ["recipe-nutrition-calc"] as const;

/** 칼로리·단백질·탄수화물·지방 네 칸 */
type Four = Pick<RecipeDraft, "kcal" | "proteinG" | "carbG" | "fatG">;

function fourOf(draft: RecipeDraft): Four {
  return {
    kcal: draft.kcal,
    proteinG: draft.proteinG,
    carbG: draft.carbG,
    fatG: draft.fatG,
  };
}

const sameFour = (a: Four, b: Four) =>
  a.kcal === b.kcal &&
  a.proteinG === b.proteinG &&
  a.carbG === b.carbG &&
  a.fatG === b.fatG;

/**
 * 분량 빈 줄을 채워 저절로 돈 계산의 결과 (design-v3 58.7-5 4번): 그 분량 칸 아래 알림 줄.
 * 새 계산이 돌거나 되돌리기를 누르면 사라진다.
 */
export type RefillResult =
  | { kind: "pending" }
  | { kind: "done"; before: string; after: string; noNutrition: boolean }
  | { kind: "none"; noNutrition: boolean }
  | { kind: "failed" };
export type Refill = { lineKey: string; name: string; result: RefillResult };

/** 마지막 계산 (재료 줄이 계산할 때와 같은 동안만 결과 줄이 보인다, 15.3) */
type LastCalc = {
  /** 분량 빈 줄을 채워 저절로 돈 계산 (15.3 1번 줄 문구가 다르다, 58.7-5) */
  refill: boolean;
  linesKey: string;
  /** 채운 네 값과 채우기 전 값 (되돌리기). 계산에 들어간 재료가 없으면 null */
  filled: { values: Four; previous: Four } | null;
  /** 계산에 들어간 재료가 하나도 없었다 (칸을 바꾸지 않음) */
  noneUsed: boolean;
  noAmount: readonly string[];
  /** noAmount 가운데 단위가 있는데 분량이 빈 재료 (B3-73 blankAmountIngredients, 58.7-7). 서버가 주지 않으면 빈 목록 */
  blankAmount: readonly string[];
  noNutrition: readonly string[];
};

export type CalcLine =
  | { kind: "filled"; onUndo: () => void; refill: boolean }
  | { kind: "none" }
  /** 1''번: 초안 한 끼 칼로리 큼 (design-v3 58.7-8). 이 훅이 아니라 폼이 화면 값으로 끼운다 */
  | { kind: "largeForOneMeal"; kcal: number }
  | { kind: "blankAmount"; names: string }
  | { kind: "noAmount"; names: string }
  | { kind: "noNutrition"; names: string }
  | { kind: "failed"; text: string };

/**
 * 레시피 폼의 "재료로 계산" (docs/design-v2.md 15.2~15.4, F2-34).
 * 누르면 지금 재료 줄(저장하지 않은 새 재료의 영양 값 포함)로 서버에 계산을 묻고 네 칸을 결과로 바로 바꾼다(묻지 않음, 되돌리기).
 * 결과 줄: 채움(되돌리기) — 네 칸을 손으로 고치면 사라짐. 빠진 재료 줄 — 네 칸을 고쳐도 남고 재료를 바꾸면 사라짐.
 * 실패는 "계산하지 못했습니다", 재료 줄 거절은 그 칸 아래 문구 + "재료를 확인해 주세요. 고칠 곳이 N곳". 스크롤하지 않는다.
 */
export function useNutritionCalc(options: {
  draft: RecipeDraft | null;
  ingredients: readonly RecipeFormIngredient[] | undefined;
  setDraft: (update: (current: RecipeDraft) => RecipeDraft) => void;
  setErrors: (errors: RecipeFormErrors) => void;
  /** 계산이 끝나 네 칸을 채웠을 때. 받는 값은 계산 직전 폼 (말로 시키기 초안의 AI 추정 알약을 없애고 그 직전 상태를 적어 둔다, 19.3) */
  onCalculated?: (before: RecipeDraft) => void;
  /** 되돌리기로 네 칸이 계산 직전 값으로 돌아갔을 때 (AI 추정 알약도 계산 직전 상태로, 19.3 "되돌리기 뒤의 알약") */
  onUndone?: () => void;
  /**
   * 계산 결과(성공·계산할 재료 없음·실패·거절)를 폼 상태에 넣는 것과 같은 묶음에서 부른다 (계산 뒤 화면 자리, 04-recipes 15.3).
   * 저절로 돈 계산이면 그 줄 키
   */
  onResult?: (refillLineKey: string | null) => void;
}) {
  const {
    draft,
    ingredients,
    setDraft,
    setErrors,
    onCalculated,
    onUndone,
    onResult,
  } = options;
  const [last, setLast] = useState<LastCalc | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [refill, setRefill] = useState<Refill | null>(null);
  // 칸 밖 숟가락 단추의 기다림(58.7-5 4번 (나))이 끝날 때 부르는 refillAt은 그때의 폼 값으로 계산한다
  const latestDraft = useRef(draft);
  latestDraft.current = draft;
  // 줄마다 마지막으로 저절로 계산한 분량 (같은 값이면 다시 돌지 않는다, 58.7-5 4번)
  const refilledAmounts = useRef(new Map<string, string>());
  const queryClient = useQueryClient();

  const linesKey = draft === null ? "" : JSON.stringify(draft.lines);
  const canCalculate = draft?.lines.some(
    (line) =>
      (line.choice !== "" && line.choice !== NEW_INGREDIENT) ||
      (line.choice === NEW_INGREDIENT && line.newName.trim() !== ""),
  );

  const run = useMutation({
    mutationKey: CALC_KEY,
    mutationFn: (sent: {
      draft: RecipeDraft;
      sentLines: RecipeDraft["lines"];
      refillOf: { lineKey: string; name: string } | null;
    }) =>
      estimateNutrition(
        toFormInput(
          { ...sent.draft, lines: sent.sentLines },
          ingredients ?? [],
          { forEstimate: true },
        ).ingredients,
      ),
    onSuccess: (outcome, { draft: sentDraft, sentLines, refillOf }) => {
      const refillWith = (result: RefillResult) => {
        if (refillOf !== null) setRefill({ ...refillOf, result });
      };
      onResult?.(refillOf === null ? null : refillOf.lineKey);
      if (outcome.kind === "unexpected") {
        setFailure(CALC_FAILED);
        refillWith({ kind: "failed" });
        haptic.error();
        return;
      }
      if (outcome.kind === "rejected") {
        const refusal = outcome.body;
        setErrors(
          toFormErrors(
            {
              ok: false,
              reason: "invalid_input",
              errors: [],
              carbFatErrors: [],
              lineErrors: refusal.lineErrors,
              lineNutritionErrors: refusal.lineNutritionErrors,
            },
            sentLines,
          ),
        );
        const count =
          refusal.lineErrors.length + refusal.lineNutritionErrors.length;
        setFailure(`재료를 확인해 주세요. 고칠 곳이 ${count}곳 있습니다.`);
        setLast(null);
        refillWith({ kind: "failed" });
        haptic.error();
        return;
      }
      const { estimate } = outcome.body;
      const used =
        sentLines.length >
        estimate.noAmountIngredients.length +
          estimate.noNutritionIngredients.length;
      const values: Four = {
        kcal: String(estimate.kcal),
        proteinG: String(estimate.proteinG),
        carbG: String(estimate.carbG),
        fatG: String(estimate.fatG),
      };
      // 계산에 들어간 재료가 하나도 없으면 칸을 바꾸지 않는다 (칼로리 0으로 저장이 거절되는 일을 막는다, 15.2)
      const noNutrition =
        refillOf !== null &&
        estimate.noNutritionIngredients.includes(refillOf.name);
      refillWith(
        used
          ? {
              kind: "done",
              before: sentDraft.kcal,
              after: values.kcal,
              noNutrition,
            }
          : { kind: "none", noNutrition },
      );
      setLast({
        refill: refillOf !== null,
        linesKey: JSON.stringify(sentDraft.lines),
        filled: used ? { values, previous: fourOf(sentDraft) } : null,
        noneUsed: !used,
        noAmount: estimate.noAmountIngredients,
        blankAmount: estimate.blankAmountIngredients ?? [],
        noNutrition: estimate.noNutritionIngredients,
      });
      if (used) {
        setDraft((current) => ({ ...current, ...values }));
        onCalculated?.(sentDraft);
      }
    },
  });

  function send(
    from: RecipeDraft,
    refillOf: { lineKey: string; name: string } | null,
  ) {
    // 계산을 기다리는 동안 다시 누르면 한 번만 (처리 중 표시는 다음 그리기 때 반영된다)
    if (queryClient.isMutating({ mutationKey: CALC_KEY }) > 0) return;
    setFailure(null);
    // 새 계산이 돌면 앞의 채움 알림 줄은 바뀐다 (58.7-5 "이 줄이 사라지는 때")
    setRefill(
      refillOf === null ? null : { ...refillOf, result: { kind: "pending" } },
    );
    // 아직 재료를 고르지 않은 빈 묶음은 보내지 않는다 (계산할 것이 없다). 거절의 줄 번호는 보낸 줄로 맞춘다
    const sentLines = from.lines.filter((line) => line.choice !== "");
    run.mutate({ draft: from, sentLines, refillOf });
  }

  function calculate() {
    if (draft === null || ingredients === undefined) return;
    send(draft, null);
  }

  /**
   * 분량 빈 줄(연 때 분량 빔)의 분량 입력이 끝났을 때 (design-v3 58.7-5 4번, ★18): 값이 0보다 큰 숫자이고
   * 바로 앞 계산 때의 값과 다르면 "재료로 계산"과 똑같이 돈다. amount를 주지 않으면 지금 폼의 그 줄 값으로.
   */
  function refillAt(lineKey: string, amount?: string) {
    const current = latestDraft.current;
    if (current === null || ingredients === undefined) return;
    const line = current.lines.find((item) => item.key === lineKey);
    if (line?.blankAtOpen !== true) return;
    const typed = amount ?? line.amount;
    const trimmed = typed.trim();
    const value = Number(trimmed);
    if (trimmed === "" || !Number.isFinite(value) || value <= 0) return;
    if (refilledAmounts.current.get(lineKey) === trimmed) return;
    refilledAmounts.current.set(lineKey, trimmed);
    const name = lineName(line, ingredients) ?? "";
    send(
      {
        ...current,
        lines: current.lines.map((item) =>
          item.key === lineKey ? { ...item, amount: typed } : item,
        ),
      },
      { lineKey, name },
    );
  }

  /**
   * 계산하지 않고 빠진 재료 줄만 보인다: 말로 시키기 초안은 서버가 이미 재료로 계산해 왔다 (19.3, B2-22 9번).
   * 칸을 채웠다는 줄(되돌리기)은 없다. 재료 줄이 이때와 같은 동안만 보인다 (15.3).
   */
  function showComputed(
    lines: RecipeDraft["lines"],
    notes: {
      noAmountIngredients: readonly string[];
      blankAmountIngredients?: readonly string[];
      noNutritionIngredients: readonly string[];
    },
  ) {
    setLast({
      refill: false,
      linesKey: JSON.stringify(lines),
      filled: null,
      noneUsed: false,
      noAmount: notes.noAmountIngredients,
      blankAmount: notes.blankAmountIngredients ?? [],
      noNutrition: notes.noNutritionIngredients,
    });
  }

  function undo() {
    if (last?.filled == null) return;
    const { previous } = last.filled;
    setDraft((current) => ({ ...current, ...previous }));
    setLast({ ...last, filled: null });
    setRefill(null);
    onUndone?.();
  }

  const resultLines: CalcLine[] = [];
  if (failure !== null) resultLines.push({ kind: "failed", text: failure });
  if (last !== null && draft !== null && last.linesKey === linesKey) {
    if (last.filled !== null && sameFour(fourOf(draft), last.filled.values)) {
      resultLines.push({ kind: "filled", onUndo: undo, refill: last.refill });
    }
    if (last.noneUsed) resultLines.push({ kind: "none" });
    // 분량 빔(2'번)을 분량 없음(2번) 위에. 2번에는 분량 빔 이름을 뺀 것만 (design-v3 58.7-7 2번, 이름은 사용자 안에서 하나뿐)
    if (last.blankAmount.length > 0) {
      resultLines.push({
        kind: "blankAmount",
        names: last.blankAmount.join(", "),
      });
    }
    const noAmountOnly = last.noAmount.filter(
      (name) => !last.blankAmount.includes(name),
    );
    if (noAmountOnly.length > 0) {
      resultLines.push({ kind: "noAmount", names: noAmountOnly.join(", ") });
    }
    if (last.noNutrition.length > 0) {
      resultLines.push({
        kind: "noNutrition",
        names: last.noNutrition.join(", "),
      });
    }
  }

  return {
    canCalculate,
    calculating: run.isPending,
    calculate,
    refillAt,
    refill,
    showComputed,
    resultLines,
  };
}
