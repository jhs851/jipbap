import { useQueryClient } from "@tanstack/react-query";
import { router, Stack, usePreventRemove } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  type HostInstance,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from "react-native";
import { ingredientsChanged } from "../../../domain/disliked-check.ts";
import type { RecipeFormInput } from "../../../domain/recipe-input.ts";
import type {
  RecipeFormIngredient,
  RecipeListView,
} from "../../../domain/recipe-pool-view.ts";
import { useAiState } from "../ai/use-ai-state";
import { RECIPE_CHANGED_WHILE_EDITING } from "../assistant/assistant-messages";
import { E2E_FAKE_PHOTO } from "../photo-fill/e2e-fake-photo";
import { PhotoFillContext } from "../photo-fill/photo-fill-context";
import { usePhotoFill } from "../photo-fill/use-photo-fill";
import { SAVE_FAILED } from "../plan/plan-messages";
import { useSettings } from "../settings/settings-requests";
import { haptic, space } from "../theme/tokens";
import { LoadError } from "../ui/load-error";
import { nativeAvailability } from "../ui/native-availability";
import { NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { blankFormNotice } from "./blank-amount-messages";
import { deleteConfirmText } from "./delete-confirm-text";
import { DISLIKED_TITLE, dislikedMessage } from "./disliked-warning-text";
import { calcLineText } from "./nutrition-calc-results";
import { RecipeActiveGroup } from "./recipe-active-group";
import {
  type RecipeDeleteBusy,
  RecipeDeleteGroup,
} from "./recipe-delete-group";
import {
  chosenIngredient,
  draftFromRecipe,
  emptyDraft,
  emptyLine,
  lineName,
  markDraftBlanks,
  NEW_INGREDIENT,
  type RecipeDraft,
  toFormInput,
} from "./recipe-draft";
import { RecipeDraftNotices } from "./recipe-draft-notices";
import {
  firstErrorKey,
  invalidNotice,
  NO_ERRORS,
  type RecipeFormErrors,
  toFormErrors,
} from "./recipe-errors";
import { RecipeForm } from "./recipe-form";
import {
  registerRecipeForm,
  unregisterRecipeForm,
} from "./recipe-form-registry";
import { RecipeFormSkeleton } from "./recipe-form-skeleton";
import { RecipeFormToolbar } from "./recipe-form-toolbar";
import { RecipeNotFound } from "./recipe-not-found";
import {
  addRecipe,
  checkDislikedIngredients,
  INGREDIENTS_QUERY_KEY,
  newIdempotencyKey,
  recipeQueryKey,
  setRecipeActive,
  updateRecipe,
  useFormIngredients,
  useRecipeEdit,
} from "./recipe-requests";
import {
  fetchHidePreview,
  RECIPE_TRASH_QUERY_KEY,
  setRecipeHidden,
} from "./recipe-trash-requests";
import { useAmountSettle } from "./use-amount-settle";
import { useAssistantRecipeDraft } from "./use-assistant-recipe-draft";
import { useCalcAnchor } from "./use-calc-anchor";
import { useChangedByAssistant } from "./use-changed-by-assistant";
import { type CalcLine, useNutritionCalc } from "./use-nutrition-calc";
import { RECIPE_LIST_QUERY_KEY, withoutRecipe } from "./use-recipe-list";
import { useRevealRefill } from "./use-reveal-refill";
import { useTargetRangeWarnings } from "./use-target-range-warnings";

const NOT_FOUND =
  "레시피를 찾을 수 없습니다. 목록으로 돌아가 다시 열어 주세요.";
const SLOT_LOCKED =
  "지금은 할 수 없는 동작입니다. 목록으로 돌아가 다시 열어 주세요.";

/** 수정 폼이 성공해 떠날 때 무엇을 했는지 (재료 화면의 돌아온 뒤 스크롤, design-v3 58.3-1) */
export type RecipeFormDone = "saved" | "activeChanged" | "deleted";

type RecipeFormScreenProps =
  | { mode: "add" }
  | {
      mode: "edit";
      recipeId: string;
      /** 저장·비활성화·다시 활성화·삭제에 성공해 떠나기 직전에 부른다 */
      onDone?: (done: RecipeFormDone) => void;
    };

/**
 * 레시피 추가·수정 화면 (docs/design-v2.md 4.3~4.7, F2-11). 목록에서 밀어 들어온다.
 * - 오른쪽 위 저장. 저장 중에는 입력·뒤로 가기·쓸기를 막는다. 성공하면 목록으로 돌아간다 (진동 success).
 * - 고친 것이 있으면 뒤로 가기·쓸기·레시피 탭 다시 누르기가 입력 버리기 경고창을 띄운다.
 * - 다른 탭에 다녀와도 화면이 남으므로 입력값과 오류 문구가 그대로다 (decisions.md 91행).
 * - 말로 시키기의 레시피 초안이 들어왔으면 그 값으로 채운 추가 폼이 확인 화면이다 (19.2·19.3). 처음부터 "고친 것 있음"이다.
 */
export function RecipeFormScreen(props: RecipeFormScreenProps) {
  const queryClient = useQueryClient();
  const recipeId = props.mode === "edit" ? props.recipeId : null;
  const onDone = props.mode === "edit" ? props.onDone : undefined;
  const ingredientsQuery = useFormIngredients(props.mode === "add");
  const editQuery = useRecipeEdit(recipeId);
  // 싫어하는 재료 문장은 폼을 열 때 읽는다. 읽지 못하면 꼬리말을 두지 않는다 (막지 않고 오류 문구도 없다, 13.8)
  const settingsQuery = useSettings();

  const [draft, setDraft] = useState<RecipeDraft | null>(null);
  const [initial, setInitial] = useState<string | null>(null);
  const [errors, setErrors] = useState<RecipeFormErrors>(NO_ERRORS);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [activeBusy, setActiveBusy] = useState(false);
  const [activeFailure, setActiveFailure] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState<RecipeDeleteBusy | null>(null);
  const [deleteFailure, setDeleteFailure] = useState<string | null>(null);
  // 저장 전 싫어하는 재료 검사 중 (design-v3 43.2): 저장 중과 같은 범위를 막는다
  const [checkingDisliked, setCheckingDisliked] = useState(false);
  const aiState = useAiState();
  const [leaving, setLeaving] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [scrollTarget, setScrollTarget] = useState<string | null>(null);
  const sectionY = useRef(new Map<string, number>());
  const scrollRef = useRef<ScrollViewInstance>(null);
  const refillNoticeRef = useRef<HostInstance>(null);
  const nextLineId = useRef(1);
  // 저장·비활성화 중인지 (빠르게 두 번 누르면 한 번만: 누를 수 없음 표시는 다음 그리기 때 반영되므로 바로 알 수 있는 값으로 막는다)
  const writing = useRef(false);
  // 추가 요청의 키: 이 폼에서 저장에 성공할 때까지 같은 값 (시간 초과 뒤 다시 저장해도 한 번만 추가, 1.17)
  const addKey = useRef(newIdempotencyKey());
  const assistant = useAssistantRecipeDraft(props.mode === "add");
  const [formKey] = useState(() => Symbol("recipe-form"));
  const changedByAssistant = useChangedByAssistant(recipeId);

  const edit = editQuery.data;
  const ingredients: readonly RecipeFormIngredient[] | undefined =
    props.mode === "add" ? ingredientsQuery.data : edit?.ingredients;

  const rangeWarnings = useTargetRangeWarnings(draft);
  const photo = usePhotoFill({
    draft,
    setDraft: (update) =>
      setDraft((current) => (current === null ? current : update(current))),
  });
  // 사진을 읽는 동안 재료로 계산·저장을 막는다 (design-v3 60.3)
  const photoReading = photo.reading !== null;
  const calc = useNutritionCalc({
    draft,
    ingredients,
    setDraft: (update) =>
      setDraft((current) => (current === null ? current : update(current))),
    setErrors,
    onCalculated: (before) => {
      assistant.onRecalculated(before);
      // 재료로 계산으로 채운 값으로 목표 범위를 다시 판정한다 (22.4, F2-45 3번)
      rangeWarnings.checkAll();
    },
    // 되돌리면 AI 추정 알약도 계산 직전 상태로 (19.3 "되돌리기 뒤의 알약")
    onUndone: () => {
      assistant.onUndone();
      // 되돌리기 뒤 화면 자리: 재료로 계산 칸을 제자리에, 포커스는 그 칸으로 (15.3 "계산 뒤 화면 자리")
      calcAnchor.hold({ kind: "undo" });
    },
    // 계산 뒤 화면 자리: 위에 생기거나 사라진 높이만큼 같은 프레임에 옮기고 결과 줄이 보이게 (15.3, 58.7-5 4번 5)
    onResult: (refillLineKey) =>
      calcAnchor.hold(
        refillLineKey === null
          ? { kind: "calc" }
          : { kind: "refill", lineKey: refillLineKey },
      ),
  });
  // 영양 묶음 결과 줄 (1 → 1' → 1'' → 2' → 2 → 3)
  const resultLines =
    draft === null
      ? []
      : withLargeForOneMeal(
          calc.resultLines,
          assistant.largeForOneMealKcal(draft),
        );
  const calcAnchor = useCalcAnchor({
    scrollRef,
    firstResultText:
      resultLines[0] === undefined || draft === null
        ? null
        : calcLineText(
            resultLines[0],
            draft.twoMeals && draft.meal !== "snack",
          ),
  });

  // 분량 빈 줄을 칸 밖 숟가락 단추로 채울 때의 기다림 (58.7-5 4번 (나))
  const amountSettle = useAmountSettle((lineKey) => calc.refillAt(lineKey));
  useRevealRefill({
    result: calc.refill?.result ?? null,
    scrollRef,
    noticeRef: refillNoticeRef,
  });

  // 불러온 값으로 한 번만 채운다 (다시 불러와도 입력하던 값을 덮지 않는다)
  useEffect(() => {
    if (draft !== null) return;
    const loaded =
      props.mode === "add"
        ? ingredientsQuery.data === undefined
          ? null
          : assistant.original === null || assistant.notes === null
            ? emptyDraft()
            : markDraftBlanks(
                assistant.original,
                assistant.notes,
                ingredientsQuery.data,
              )
        : edit === undefined || edit === null
          ? null
          : draftFromRecipe(edit.recipe);
    if (loaded === null) return;
    nextLineId.current = loaded.lines.length;
    setDraft(loaded);
    // 초안 폼은 "추가 폼에 무엇이든 입력·선택한" 상태다: 빈 폼과 비교한다 (19.2, 4.6)
    setInitial(
      JSON.stringify(assistant.original === null ? loaded : emptyDraft()),
    );
    // 초안은 서버가 재료로 계산해 왔다: 빠진 재료 줄이 처음부터 보인다 (19.3, 15.3).
    // 초안이 목표 범위 밖이면 처음 열 때부터 경고가 보인다 (22.4)
    if (assistant.notes !== null) {
      rangeWarnings.checkAll();
      calc.showComputed(loaded.lines, assistant.notes);
    }
    // calc는 그릴 때마다 새 값이지만 폼을 채운 뒤에는 위에서 바로 돌아간다 (한 번만 채운다)
  }, [
    draft,
    props.mode,
    ingredientsQuery.data,
    edit,
    assistant.original,
    assistant.notes,
    calc,
    rangeWarnings,
  ]);

  // 새 재료 묶음이나 맨 위 오류 칸이 그려진 뒤 그 자리로 스크롤한다 (4.4의 5, 4.5)
  useEffect(() => {
    if (scrollTarget === null) return;
    const y = sectionY.current.get(scrollTarget);
    if (y === undefined) return;
    scrollRef.current?.scrollTo({ y, animated: true });
    setScrollTarget(null);
  });

  useEffect(() => {
    if (leaving) router.back();
  }, [leaving]);

  const dirty = draft !== null && JSON.stringify(draft) !== initial;
  // 대화 시트가 초안을 열기 전에 저장하지 않은 입력이 있는지 본다 (19.2)
  useEffect(() => {
    registerRecipeForm(formKey, dirty);
  }, [formKey, dirty]);
  useEffect(() => () => unregisterRecipeForm(formKey), [formKey]);
  // 추정 표시는 탄수화물·지방이 불러온 값 그대로일 때만 (하나라도 달라지면 바로 사라지고, 되돌리면 다시 보인다. 13.4)
  const loaded = edit === undefined || edit === null ? null : edit.recipe;
  const carbFatEstimated =
    loaded !== null &&
    draft !== null &&
    loaded.carbFatEstimated &&
    draft.carbG === (loaded.carbG === null ? "" : String(loaded.carbG)) &&
    draft.fatG === (loaded.fatG === null ? "" : String(loaded.fatG));
  usePreventRemove(
    // 사진을 고른 폼은 입력한 폼이다: 읽는 중 뒤로 가면 입력 버리기 경고창, 버리면 요청도 버린다 (60.3)
    (dirty ||
      photoReading ||
      saving ||
      checkingDisliked ||
      activeBusy ||
      deleteBusy !== null) &&
      !leaving &&
      !discarding,
    ({ repeat }) => {
      // 저장·삭제 중에는 떠나지 않는다 (4.6, 36.1)
      if (saving || checkingDisliked || activeBusy || deleteBusy !== null)
        return;
      Alert.alert(
        "입력한 내용을 버릴까요?",
        "저장하지 않은 내용이 사라집니다.",
        [
          { text: "계속 입력", style: "cancel" },
          {
            text: "버리기",
            style: "destructive",
            onPress: () => {
              setDiscarding(true);
              repeat();
            },
          },
        ],
      );
    },
  );

  function refreshAfterSave() {
    queryClient.invalidateQueries({ queryKey: RECIPE_LIST_QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: RECIPE_TRASH_QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: INGREDIENTS_QUERY_KEY });
    if (recipeId !== null) {
      queryClient.invalidateQueries({ queryKey: recipeQueryKey(recipeId) });
    }
    // 레시피 이름·쿠팡 검색어는 식단과 장보기에도 보인다
    queryClient.invalidateQueries({ queryKey: ["week-plan"] });
    queryClient.invalidateQueries({ queryKey: ["shopping-list"] });
  }

  /**
   * 저장 전 싫어하는 재료 검사를 할지 (design-v3 43.1): AI 켜짐·동의, 설정 문장이 있음, 새 레시피이거나 재료 종류가 바뀜.
   * 서버도 같은 판단을 해 "검사 안 함"으로 답한다. 앱은 부르지 않아도 되는 때를 미리 거른다
   */
  function shouldCheckDisliked(lines: RecipeFormInput["ingredients"]) {
    if (aiState !== "enabled") return false;
    if ((settingsQuery.data?.dislikedIngredients ?? "").trim() === "") {
      return false;
    }
    if (props.mode === "add" || edit === undefined || edit === null)
      return true;
    return ingredientsChanged(
      edit.recipe.lines.map((line) => line.ingredientId),
      lines.map((line) =>
        line.kind === "new"
          ? { kind: "new" as const }
          : {
              kind: "existing" as const,
              ingredientId: Number(line.ingredientId),
            },
      ),
    );
  }

  /** 걸린 재료 중 폼에서 가장 위의 재료 묶음 (고치기를 누르면 그리로 스크롤, 43.3) */
  function firstLineOf(found: readonly string[]): string | null {
    if (draft === null || ingredients === undefined) return null;
    const line = draft.lines.find((candidate) => {
      const name =
        candidate.choice === NEW_INGREDIENT
          ? candidate.newName.trim()
          : chosenIngredient(candidate, ingredients)?.name;
      return name !== undefined && found.includes(name);
    });
    return line?.key ?? null;
  }

  async function save(skipDislikedCheck = false) {
    if (
      draft === null ||
      ingredients === undefined ||
      writing.current ||
      calc.calculating ||
      photoReading
    )
      return;
    // 저장은 숟가락 기다림을 버린다: 계산하지 않고 보이는 값으로 저장한다 (58.7-5 4번, B3-72 7-1)
    amountSettle.cancel();
    writing.current = true;
    setNotice(null);
    setActiveFailure(null);
    setDeleteFailure(null);
    const input = toFormInput(draft, ingredients);
    if (!skipDislikedCheck && shouldCheckDisliked(input.ingredients)) {
      setCheckingDisliked(true);
      const found = await checkDislikedIngredients(input.ingredients, recipeId);
      setCheckingDisliked(false);
      if (found.length > 0) {
        // 막지 않는다 (SPEC 3장): 고치기면 폼에 남고, 그래도 저장이면 다시 검사하지 않고 저장한다
        Alert.alert(DISLIKED_TITLE, dislikedMessage(found), [
          {
            text: "고치기",
            style: "cancel",
            onPress: () => {
              writing.current = false;
              setScrollTarget(firstLineOf(found));
            },
          },
          {
            text: "그래도 저장",
            onPress: () => {
              writing.current = false;
              void save(true);
            },
          },
        ]);
        return;
      }
    }
    setSaving(true);
    const outcome =
      props.mode === "add"
        ? await addRecipe(input, addKey.current)
        : await updateRecipe(props.recipeId, input);
    writing.current = false;
    setSaving(false);
    if (outcome.kind === "success") {
      refreshAfterSave();
      haptic.success();
      onDone?.("saved");
      setLeaving(true);
      return;
    }
    haptic.error();
    if (outcome.kind === "unexpected") {
      setNotice(SAVE_FAILED);
      // 서버에서는 저장됐을 수도 있어 목록을 조용히 다시 읽는다 (1.17). 폼의 입력은 그대로 둔다
      queryClient.invalidateQueries({ queryKey: RECIPE_LIST_QUERY_KEY });
      return;
    }
    const refusal = outcome.body;
    if (refusal.reason === "invalid_input") {
      const formErrors = toFormErrors(refusal, draft.lines);
      setErrors(formErrors);
      setNotice(invalidNotice(refusal));
      setScrollTarget(firstErrorKey(formErrors, draft.lines));
      return;
    }
    setErrors(NO_ERRORS);
    setNotice(refusal.reason === "not_found" ? NOT_FOUND : SLOT_LOCKED);
  }

  async function toggleActive() {
    if (edit === undefined || edit === null || recipeId === null) return;
    if (writing.current) return;
    writing.current = true;
    setActiveBusy(true);
    setActiveFailure(null);
    setDeleteFailure(null);
    const outcome = await setRecipeActive(recipeId, !edit.recipe.isActive);
    writing.current = false;
    setActiveBusy(false);
    if (outcome.kind === "success") {
      refreshAfterSave();
      haptic.success();
      onDone?.("activeChanged");
      setLeaving(true);
      return;
    }
    haptic.error();
    setActiveFailure(
      outcome.kind === "rejected" && outcome.body.reason === "not_found"
        ? NOT_FOUND
        : SAVE_FAILED,
    );
  }

  // 삭제 (design-v3 36.1~36.3): 조합 수를 물은 뒤(5초까지) 확인 창, 삭제하면 목록으로 돌아간다
  async function startDelete() {
    if (edit === undefined || edit === null || recipeId === null) return;
    if (writing.current) return;
    writing.current = true;
    setDeleteBusy("checking");
    setDeleteFailure(null);
    setActiveFailure(null);
    const preview = await fetchHidePreview(recipeId);
    const text = deleteConfirmText(edit.recipe.name, preview, dirty);
    // 확인 창이 떠 있는 동안 단추 칸은 처리 중이 아니다. 다른 입력은 writing이 막는다
    setDeleteBusy(null);
    Alert.alert(text.title, text.message, [
      {
        text: "취소",
        style: "cancel",
        onPress: () => {
          writing.current = false;
        },
      },
      {
        text: text.confirm,
        style: "destructive",
        onPress: () => void confirmDelete(recipeId),
      },
    ]);
  }

  async function confirmDelete(id: string) {
    setDeleteBusy("deleting");
    const outcome = await setRecipeHidden(id, true);
    writing.current = false;
    setDeleteBusy(null);
    if (outcome.kind === "success") {
      // 돌아갈 목록에서 바로 뺀다. 다시 읽기만 믿으면 그 응답이 늦거나 실패할 때 지운 레시피가 남아 보인다
      queryClient.setQueryData<RecipeListView>(RECIPE_LIST_QUERY_KEY, (view) =>
        view === undefined ? view : withoutRecipe(view, Number(id)),
      );
      refreshAfterSave();
      haptic.success();
      onDone?.("deleted");
      setLeaving(true);
      return;
    }
    haptic.error();
    if (outcome.kind === "rejected" && outcome.body.reason === "not_found") {
      setNotice(NOT_FOUND);
      return;
    }
    setDeleteFailure(outcome.kind === "unexpected" ? SAVE_FAILED : SLOT_LOCKED);
  }

  const title = props.mode === "add" ? "레시피 추가" : "레시피 수정";
  const loadFailed =
    props.mode === "add" ? ingredientsQuery.isError : editQuery.isError;
  const notFound = props.mode === "edit" && edit === null;

  const header = (
    <>
      <Stack.Screen
        options={{
          title,
          gestureEnabled:
            !saving && !checkingDisliked && !activeBusy && deleteBusy === null,
        }}
      />
      {draft !== null && ingredients !== undefined && !notFound && (
        <RecipeFormToolbar
          saving={saving || checkingDisliked}
          busyLabel={checkingDisliked ? "싫어하는 재료 확인하는 중" : "저장 중"}
          disabled={
            activeBusy ||
            deleteBusy !== null ||
            calc.calculating ||
            photoReading
          }
          onSave={() => void save()}
        />
      )}
    </>
  );

  if (notFound) {
    return (
      <>
        {header}
        <ReadableScroll testID="recipe-form-screen">
          <RecipeNotFound />
        </ReadableScroll>
      </>
    );
  }
  if (draft === null || ingredients === undefined) {
    const retry = () =>
      props.mode === "add" ? ingredientsQuery.refetch() : editQuery.refetch();
    return (
      <>
        {header}
        <ReadableScroll testID="recipe-form-screen">
          {loadFailed ? (
            <LoadError
              onRetry={retry}
              retrying={
                props.mode === "add"
                  ? ingredientsQuery.isFetching
                  : editQuery.isFetching
              }
            />
          ) : (
            <RecipeFormSkeleton />
          )}
        </ReadableScroll>
      </>
    );
  }

  // 연 때 분량 빔이던 줄 중 아직 빈 줄의 재료 이름 (58.7-5 3번, 초안은 58.7-7 3번 4b번 줄). 채우거나 빼면 빠진다.
  // 초안에서 단위가 달라 비운 줄은 4'번 줄이 말하므로 뺀다
  const blankNames = draft.lines
    .filter(
      (line) =>
        line.blankAtOpen === true &&
        line.unitMismatch !== true &&
        line.amount.trim() === "",
    )
    .map((line) => lineName(line, ingredients))
    .filter((name): name is string => name !== undefined && name !== "");
  const blankNotice =
    blankNames.length === 0 ? null : (
      <NoticeLine kind="notice" text={blankFormNotice(blankNames)} />
    );

  // 수정 폼은 맨 위 실패 줄 아래(58.7-5 3번), 초안 폼은 초안 알림 줄들의 4'번 줄 다음(58.7-7 3번 4b번 줄)
  const editBlankNotice = assistant.notes === null ? blankNotice : null;

  // 저장·비활성화·삭제 중에는 폼 전체를 막는다 (4.6). 계산하는 동안에는 네 칸·재료·저장만 (계산에 쓴 재료와 결과가 어긋나지 않게, 15.2)
  const busy = saving || activeBusy || deleteBusy !== null;

  return (
    <>
      {header}
      {/* 한 칸 화면의 바탕: 안전 영역 좌우(Duo 옆 레일 84), 넓은 배치의 읽기 폭, 대화 막대·키보드 아래 여백 (1.16, 4.8) */}
      <ReadableScroll
        testID="recipe-form-screen"
        scrollRef={scrollRef}
        contentOffset={calcAnchor.contentOffset}
      >
        <PhotoFillContext
          value={nativeAvailability.photoFill || E2E_FAKE_PHOTO ? photo : null}
        >
          <RecipeForm
            mode={props.mode}
            savedTwoMeals={
              edit === undefined || edit === null
                ? null
                : (edit.recipe.twoMeals ?? false)
            }
            leftoverCellCount={
              edit === undefined || edit === null
                ? 0
                : (edit.recipe.leftoverCellCount ?? 0)
            }
            savedSnack={
              edit !== undefined &&
              edit !== null &&
              (edit.recipe.meals ?? [edit.recipe.slot]).includes("snack")
            }
            draft={draft}
            ingredients={ingredients}
            errors={errors}
            disabled={busy}
            calculating={calc.calculating}
            onChange={setDraft}
            onAddLine={() => {
              const key = `line-${nextLineId.current}`;
              nextLineId.current += 1;
              setDraft({ ...draft, lines: [...draft.lines, emptyLine(key)] });
              setScrollTarget(key);
            }}
            onSectionLayout={(key, y) => sectionY.current.set(key, y)}
            carbFatEstimated={carbFatEstimated}
            dislikedIngredients={
              settingsQuery.data?.dislikedIngredients ?? null
            }
            aiEstimated={assistant.pillsOf(draft)}
            rangeWarnings={rangeWarnings}
            calc={{
              enabled:
                calc.canCalculate === true &&
                !photoReading &&
                !saving &&
                !activeBusy &&
                deleteBusy === null,
              calculating: calc.calculating,
              onCalculate: () => {
                // 재료로 계산이 같은 일을 한다: 숟가락 기다림을 버린다 (58.7-5 4번)
                amountSettle.cancel();
                calc.calculate();
              },
              resultLines,
              buttonRef: calcAnchor.buttonRef,
              resultsRef: calcAnchor.resultsRef,
              firstResultRef: calcAnchor.firstResultRef,
            }}
            lineRef={calcAnchor.lineRef}
            refill={calc.refill}
            refillNoticeRef={refillNoticeRef}
            onAmountEnd={calc.refillAt}
            onSpoonOutside={amountSettle.spoonPressed}
            onAmountPress={amountSettle.amountPressed}
            notice={
              <>
                {notice !== null && (
                  <View
                    style={[
                      styles.notice,
                      editBlankNotice !== null && styles.noticeBeforeBlank,
                    ]}
                  >
                    <NoticeLine kind="failure" text={notice} />
                  </View>
                )}
                {editBlankNotice !== null && (
                  <View style={styles.notice} testID="recipe-form-blank-notice">
                    {editBlankNotice}
                  </View>
                )}
                {changedByAssistant && (
                  <View style={styles.notice}>
                    <NoticeLine
                      kind="notice"
                      text={RECIPE_CHANGED_WHILE_EDITING}
                    />
                  </View>
                )}
                {assistant.notes !== null && (
                  <RecipeDraftNotices
                    notes={assistant.notes}
                    blankNotice={blankNotice}
                    onOpenSameName={(id) => router.replace(`/recipes/${id}`)}
                  />
                )}
              </>
            }
            activeGroup={
              props.mode === "edit" && edit ? (
                <>
                  <RecipeActiveGroup
                    isActive={edit.recipe.isActive}
                    busy={activeBusy}
                    disabled={
                      saving ||
                      checkingDisliked ||
                      deleteBusy !== null ||
                      calc.calculating
                    }
                    failure={activeFailure}
                    onToggle={toggleActive}
                  />
                  <RecipeDeleteGroup
                    recipeName={edit.recipe.name}
                    busy={deleteBusy}
                    disabled={
                      saving ||
                      checkingDisliked ||
                      activeBusy ||
                      calc.calculating
                    }
                    failure={deleteFailure}
                    onDelete={startDelete}
                  />
                </>
              ) : null
            }
          />
        </PhotoFillContext>
      </ReadableScroll>
    </>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingBottom: space.xs },
  // 실패 줄과 분량 빈 재료 알림 줄 사이 4 (design-v3 58.7-5 3번)
  noticeBeforeBlank: { paddingBottom: space.xxs },
});

/**
 * 영양 결과 줄에 1''번(초안 한 끼 칼로리 큼)을 끼운다 (design-v3 58.7-8 3번, v2 15.3 순서 1 → 1' → 1'' → 2' → 2 → 3).
 * 계산 결과 줄(실패·1·1')보다 아래, 빠진 재료 줄(2'·2·3)보다 위.
 */
function withLargeForOneMeal(
  lines: readonly CalcLine[],
  kcal: number | null,
): readonly CalcLine[] {
  if (kcal === null) return lines;
  const after = lines.findLastIndex(
    (line) =>
      line.kind === "failed" || line.kind === "filled" || line.kind === "none",
  );
  return [
    ...lines.slice(0, after + 1),
    { kind: "largeForOneMeal", kcal },
    ...lines.slice(after + 1),
  ];
}
