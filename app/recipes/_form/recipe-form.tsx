"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { MAIN_PROTEINS } from "@/domain/recipe";
import type { RecipeInputRefusal } from "@/domain/recipe-input";
import type {
  RecipeDetail,
  RecipeFormIngredient,
} from "@/domain/recipe-pool-view";
import type { UnexpectedFailure } from "@/domain/write-result";
import { SECONDARY_BUTTON } from "../../_components/button-class";
import {
  addRecipeAction,
  setRecipeActiveAction,
  updateRecipeAction,
} from "../actions";
import { MAIN_PROTEIN_LABELS } from "../recipe-format";
import { ActiveCard } from "./active-card";
import { FIELD_LABEL } from "./control-class";
import { DiscardConfirmDialog } from "./discard-confirm-dialog";
import { FieldError } from "./field-error";
import { IngredientLineCard } from "./ingredient-line-card";
import {
  chosenIngredient,
  draftFromRecipe,
  emptyDraft,
  emptyLine,
  type LineDraft,
  type RecipeDraft,
  toFormInput,
} from "./recipe-draft";
import {
  errorIdOf,
  FIELD_IDS,
  firstErrorTarget,
  invalidNotice,
  lineFieldId,
  NO_ERRORS,
  type RecipeFormErrors,
  toFormErrors,
} from "./recipe-errors";
import { RecipeFormBottomBar } from "./recipe-form-bottom-bar";
import { RecipeFormHeader } from "./recipe-form-header";
import { SelectField } from "./select-field";
import { SlotChoice } from "./slot-choice";
import { SlotLocked } from "./slot-locked";
import { TextField } from "./text-field";
import { useLeaveToList } from "./use-leave-to-list";

/** 저장이 예상 못 한 오류로 실패했을 때 (docs/design.md 1.9) */
const SAVE_FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
/** 표에 없는 거절 (not_found, slot_locked 등. docs/api.md 18장, design.md 2.6의 "여기에 없는 거절") */
const NOT_POSSIBLE =
  "지금은 할 수 없는 동작입니다. 화면을 새로고침한 뒤 다시 시도해 주세요.";

type BusyAction = "save" | "active";

/** 서버 액션을 부른다. 서버에 닿지 못했을 때(연결 끊김 등)도 저장 실패로 본다 (V5) */
async function reachServer<Result>(
  call: () => Promise<Result>,
): Promise<Result | UnexpectedFailure> {
  try {
    return await call();
  } catch {
    return { ok: false, reason: "unexpected" };
  }
}

interface RecipeFormProps {
  /** 수정이면 그 레시피. 없으면 추가 폼이다 */
  recipe?: RecipeDetail;
  /** 재료 선택 칸의 재료 전부 (이름 가나다순) */
  ingredients: readonly RecipeFormIngredient[];
}

/**
 * 레시피 추가·수정 폼 (docs/design.md 4.3 ~ 4.5). 레시피 화면에 딸린 전체 화면이다.
 *
 * - 저장을 누르면 서버가 검사한다. 거절되면 항목마다 아래에 문구, 저장 버튼 위에 실패 알림, 포커스는 맨 위 오류로 (4.4).
 *   문구는 다음 저장까지 남는다.
 * - 저장이 예상 못 한 오류로 실패하면 입력하던 값(재료 줄 포함)이 그대로 남고 알림 줄에 1.9의 문구 (V5).
 * - 저장되면 목록으로 돌아간다. 비활성화·다시 활성화도 저장되면 목록으로 돌아간다 (4.5).
 * - 고친 것이 있을 때 취소·뒤로 가기 버튼은 확인 창을 거친다.
 */
export function RecipeForm({ recipe, ingredients }: RecipeFormProps) {
  const isEdit = recipe !== undefined;
  const goToList = useLeaveToList();
  const [initialDraft] = useState(() =>
    recipe === undefined ? emptyDraft() : draftFromRecipe(recipe),
  );
  const [draft, setDraft] = useState(initialDraft);
  const nextLineNumber = useRef(initialDraft.lines.length);
  const [errors, setErrors] = useState<RecipeFormErrors>(NO_ERRORS);
  const [saveFailure, setSaveFailure] = useState<string | null>(null);
  const [activeFailure, setActiveFailure] = useState<string | null>(null);
  const [isConfirmingDiscard, setIsConfirmingDiscard] = useState(false);
  // 포커스를 보낼 입력 칸 id. 저장이 끝나 입력 칸이 다시 눌릴 수 있게 된 뒤에 보낸다
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<BusyAction | null>(null);
  const [isPending, startTransition] = useTransition();

  const isBusy = isPending && busyAction !== null;
  const isDirty = JSON.stringify(draft) !== JSON.stringify(initialDraft);

  // 폼을 떠나는 동작(저장, 비활성화, 취소, 버리기)으로 목록에 가면, 다음에 열 때 저장된 값에서 새로 시작한다.
  // 앞서 본 화면은 숨은 채 상태가 남아 있다가(Activity) 같은 주소로 돌아오면 그대로 나타나서다
  // (node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md). 하단 탭으로 떠났을 때는 입력하던 값을 남긴다.
  const shouldReset = useRef(false);

  useLayoutEffect(() => {
    return () => {
      if (!shouldReset.current) return;
      shouldReset.current = false;
      setDraft(initialDraft);
      setErrors(NO_ERRORS);
      setSaveFailure(null);
      setActiveFailure(null);
      setIsConfirmingDiscard(false);
      setFocusTarget(null);
      setBusyAction(null);
      nextLineNumber.current = initialDraft.lines.length;
    };
  }, [initialDraft]);

  function leaveToList() {
    shouldReset.current = true;
    goToList();
  }

  useEffect(() => {
    if (focusTarget === null || isBusy) return;
    document.getElementById(focusTarget)?.focus();
    setFocusTarget(null);
  }, [focusTarget, isBusy]);

  function update(patch: Partial<RecipeDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function updateLine(key: string, patch: Partial<LineDraft>) {
    setDraft((current) => ({
      ...current,
      lines: current.lines.map((line) =>
        line.key === key ? { ...line, ...patch } : line,
      ),
    }));
  }

  function removeLine(key: string) {
    setDraft((current) => ({
      ...current,
      lines: current.lines.filter((line) => line.key !== key),
    }));
  }

  /** 빈 재료 카드를 맨 뒤에 더하고 그 카드의 선택 칸으로 포커스를 보낸다 (4.3) */
  function addLine() {
    const key = `line-${nextLineNumber.current}`;
    nextLineNumber.current += 1;
    setDraft((current) => ({
      ...current,
      lines: [...current.lines, emptyLine(key)],
    }));
    setFocusTarget(lineFieldId(key, "ingredient"));
  }

  function showRefusal(refusal: RecipeInputRefusal) {
    const nextErrors = toFormErrors(refusal, draft.lines);
    setErrors(nextErrors);
    setSaveFailure(invalidNotice(refusal));
    setFocusTarget(
      firstErrorTarget(
        nextErrors,
        draft,
        (line) => chosenIngredient(line, ingredients)?.noAmount ?? false,
      ),
    );
  }

  function save() {
    setBusyAction("save");
    setSaveFailure(null);
    setActiveFailure(null);
    startTransition(async () => {
      const input = toFormInput(draft, ingredients, !isEdit);
      const result = await reachServer(() =>
        isEdit
          ? updateRecipeAction({ ...input, recipeId: recipe.id })
          : addRecipeAction(input),
      );
      if (result.ok) {
        leaveToList();
        return;
      }
      if (result.reason === "invalid_input") {
        showRefusal(result);
        return;
      }
      setErrors(NO_ERRORS);
      setSaveFailure(
        result.reason === "unexpected" ? SAVE_FAILED : NOT_POSSIBLE,
      );
    });
  }

  function toggleActive() {
    if (recipe === undefined) return;
    setBusyAction("active");
    setActiveFailure(null);
    startTransition(async () => {
      const result = await reachServer(() =>
        setRecipeActiveAction({
          recipeId: recipe.id,
          isActive: !recipe.isActive,
        }),
      );
      if (result.ok) {
        leaveToList();
        return;
      }
      setActiveFailure(
        result.reason === "unexpected" ? SAVE_FAILED : NOT_POSSIBLE,
      );
    });
  }

  function requestLeave() {
    if (isDirty) setIsConfirmingDiscard(true);
    else leaveToList();
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="px-4 pb-6">
        <RecipeFormHeader
          title={isEdit ? "레시피 수정" : "레시피 추가"}
          onBack={requestLeave}
        />
        {/* 저장 중에는 입력 칸을 누를 수 없다 (4.5) */}
        <fieldset disabled={isBusy} className="min-w-0">
          <div className="flex flex-col gap-4 pt-2">
            {isEdit ? (
              <SlotLocked slot={recipe.slot} />
            ) : (
              <SlotChoice
                value={draft.slot}
                onChange={(slot) => update({ slot })}
                error={errors.fields.slot}
              />
            )}
            <TextField
              id={FIELD_IDS.name}
              label="이름"
              value={draft.name}
              onChange={(name) => update({ name })}
              error={errors.fields.name}
              placeholder="예: 닭가슴살 스테이크 + 밥"
              maxLength={40}
            />
            {draft.slot === "snack" ? (
              <div>
                <p className={FIELD_LABEL}>주 단백질</p>
                <p className="text-caption text-ink-muted">
                  간식은 주 단백질을 정하지 않습니다.
                </p>
                {errors.fields.mainProtein !== undefined && (
                  <FieldError
                    id={errorIdOf(FIELD_IDS.mainProtein)}
                    message={errors.fields.mainProtein}
                  />
                )}
              </div>
            ) : (
              <SelectField
                id={FIELD_IDS.mainProtein}
                label="주 단백질"
                value={draft.mainProtein}
                onChange={(value) =>
                  update({
                    mainProtein:
                      MAIN_PROTEINS.find((item) => item === value) ?? "",
                  })
                }
                error={errors.fields.mainProtein}
              >
                <option value="">고르기</option>
                {MAIN_PROTEINS.map((protein) => (
                  <option key={protein} value={protein}>
                    {MAIN_PROTEIN_LABELS[protein]}
                  </option>
                ))}
              </SelectField>
            )}
            <div className="grid grid-cols-2 gap-3">
              <TextField
                id={FIELD_IDS.kcal}
                label="칼로리"
                value={draft.kcal}
                onChange={(kcal) => update({ kcal })}
                error={errors.fields.kcal}
                unit="kcal"
                inputMode="numeric"
              />
              <TextField
                id={FIELD_IDS.proteinG}
                label="단백질"
                value={draft.proteinG}
                onChange={(proteinG) => update({ proteinG })}
                error={errors.fields.proteinG}
                unit="g"
                inputMode="numeric"
              />
            </div>
          </div>

          <section aria-labelledby="recipe-ingredients-title">
            <h2
              id="recipe-ingredients-title"
              className="pt-6 pb-2 text-heading"
            >
              재료
            </h2>
            <p className="text-caption text-ink-muted">
              김치·양파·마늘·김·숙주를 뺀 채소는 싫어하는 재료입니다. 넣어도
              저장은 됩니다.
            </p>
            {errors.fields.ingredients !== undefined && (
              <FieldError
                id={errorIdOf(FIELD_IDS.ingredients)}
                message={errors.fields.ingredients}
              />
            )}
            <ul className="mt-3 flex flex-col gap-2">
              {draft.lines.map((line) => (
                <IngredientLineCard
                  key={line.key}
                  line={line}
                  ingredients={ingredients}
                  errors={errors.lines[line.key] ?? {}}
                  onChange={(patch) => updateLine(line.key, patch)}
                  onRemove={() => removeLine(line.key)}
                />
              ))}
            </ul>
            <button
              type="button"
              // 재료가 0개일 때의 오류(4.4)는 입력 칸이 없어 포커스를 이 버튼으로 보낸다
              id={FIELD_IDS.ingredients}
              aria-describedby={
                errors.fields.ingredients === undefined
                  ? undefined
                  : errorIdOf(FIELD_IDS.ingredients)
              }
              className={`${SECONDARY_BUTTON} mt-2 h-12 w-full`}
              onClick={addLine}
            >
              + 재료 추가
            </button>
          </section>
        </fieldset>

        {isEdit && (
          <ActiveCard
            isActive={recipe.isActive}
            isBusy={isBusy && busyAction === "active"}
            disabled={isBusy && busyAction !== "active"}
            failure={activeFailure}
            onToggle={toggleActive}
          />
        )}
      </div>

      <RecipeFormBottomBar
        isSaving={isBusy && busyAction === "save"}
        disabled={isBusy && busyAction !== "save"}
        failure={saveFailure}
        onCancel={requestLeave}
        onSave={save}
      />

      <DiscardConfirmDialog
        open={isConfirmingDiscard}
        onCancel={() => setIsConfirmingDiscard(false)}
        onDiscard={() => {
          setIsConfirmingDiscard(false);
          leaveToList();
        }}
      />
    </div>
  );
}
