import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Alert } from "react-native";
import type {
  RecipeTrashItem,
  RecipeTrashView,
} from "../../../domain/recipe-trash.ts";
import { SAVE_FAILED } from "../plan/plan-messages";
import { haptic } from "../theme/tokens";
import { recipeQueryKey } from "./recipe-requests";
import {
  purgeRecipe,
  RECIPE_TRASH_QUERY_KEY,
  setRecipeHidden,
} from "./recipe-trash-requests";
import {
  PURGE_IN_USE,
  purgeConfirmMessage,
  purgedMessage,
  restoredMessage,
  TRASH_OTHER_REFUSAL,
} from "./trash-messages";
import type { TrashRowBusy } from "./trash-row";
import { RECIPE_LIST_QUERY_KEY } from "./use-recipe-list";

export type TrashNotice = { kind: "done" | "failure"; text: string };

/**
 * 휴지통의 되살리기·완전히 삭제 (design-v3 36.6). 한 번에 하나만 처리하고, 결과는 화면 맨 위 알림 줄 하나로 보인다.
 * 성공하면 그 칸을 캐시에서 바로 빼고(칸이 사라짐) 목록·휴지통·식단·그 레시피 보기를 다시 읽게 한다.
 */
export function useTrashActions() {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<{ id: number; kind: TrashRowBusy } | null>(
    null,
  );
  const [notice, setNotice] = useState<TrashNotice | null>(null);
  // 빠르게 두 번 눌러도 한 번만 (누를 수 없음 표시는 다음 그리기 때 반영된다)
  const working = useRef(false);

  function removeRow(id: number) {
    queryClient.setQueryData<RecipeTrashView>(RECIPE_TRASH_QUERY_KEY, (view) =>
      view === undefined
        ? view
        : { recipes: view.recipes.filter((recipe) => recipe.id !== id) },
    );
    queryClient.invalidateQueries({ queryKey: RECIPE_TRASH_QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: RECIPE_LIST_QUERY_KEY });
    // 식단 칸의 휴지통 알약 (36.5)
    queryClient.invalidateQueries({ queryKey: ["week-plan"] });
    // 레시피 보기 머리의 휴지통 알약 (42.2). 식단에서 열어 둔 보기가 되살린 뒤에도 휴지통으로 남아 보이지 않게
    queryClient.invalidateQueries({ queryKey: recipeQueryKey(String(id)) });
  }

  function fail(text: string) {
    haptic.error();
    setNotice({ kind: "failure", text });
  }

  async function restore(recipe: RecipeTrashItem) {
    if (working.current) return;
    working.current = true;
    setBusy({ id: recipe.id, kind: "restore" });
    setNotice(null);
    const outcome = await setRecipeHidden(recipe.id, false);
    working.current = false;
    setBusy(null);
    if (outcome.kind === "success") {
      haptic.light();
      removeRow(recipe.id);
      setNotice({ kind: "done", text: restoredMessage(recipe.name) });
      return;
    }
    fail(outcome.kind === "unexpected" ? SAVE_FAILED : TRASH_OTHER_REFUSAL);
  }

  function purge(recipe: RecipeTrashItem) {
    if (working.current) return;
    Alert.alert("완전히 삭제할까요?", purgeConfirmMessage(recipe.name), [
      { text: "취소", style: "cancel" },
      {
        text: "완전히 삭제",
        style: "destructive",
        onPress: () => void purgeConfirmed(recipe),
      },
    ]);
  }

  async function purgeConfirmed(recipe: RecipeTrashItem) {
    if (working.current) return;
    working.current = true;
    setBusy({ id: recipe.id, kind: "purge" });
    setNotice(null);
    const outcome = await purgeRecipe(recipe.id);
    working.current = false;
    setBusy(null);
    if (outcome.kind === "success") {
      haptic.light();
      removeRow(recipe.id);
      setNotice({ kind: "done", text: purgedMessage(recipe.name) });
      return;
    }
    if (outcome.kind === "unexpected") {
      fail(SAVE_FAILED);
      return;
    }
    if (outcome.body.reason === "recipe_in_use") {
      fail(PURGE_IN_USE);
      // 조용히 다시 읽어 그 칸을 자물쇠 줄 모양으로 (36.6)
      queryClient.invalidateQueries({ queryKey: RECIPE_TRASH_QUERY_KEY });
      return;
    }
    fail(TRASH_OTHER_REFUSAL);
  }

  return {
    busy,
    notice,
    clearNotice: () => setNotice(null),
    restore,
    purge,
  };
}
