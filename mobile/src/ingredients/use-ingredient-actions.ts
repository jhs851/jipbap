import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Alert } from "react-native";
import type { IngredientUnit } from "../../../domain/ingredient.ts";
import type { IngredientDetailView } from "../../../domain/ingredient-manage.ts";
import { alsoDeletedItems, unitNoUseAlert } from "./change-confirm-text";
import {
  blockedAlert,
  CHECKING,
  deleteNoUseAlert,
  PREVIEW_FAILED,
} from "./ingredient-messages";
import { clearIngredientNotice } from "./ingredient-notice";
import { fetchDeletePreview, fetchUnitPreview } from "./ingredient-requests";
import { setPendingIngredientChange } from "./pending-ingredient-change";
import {
  leaveTo,
  markDeletedElsewhere,
  type PerformResult,
  performDelete,
  performUnitChange,
} from "./perform-ingredient-change";

/** 재료 화면에서 처리 중인 것: 미리 보기 읽기(지우기·단위), 경고창에서 시작한 쓰기 */
type Busy = "delete-check" | "unit-check" | "deleting" | "changing";

const BUSY_LABEL: Partial<Record<Busy, string>> = {
  "delete-check": CHECKING,
  deleting: "지우는 중…",
};

/**
 * 재료 화면의 지우기·단위 바꾸기 시작 (design-v3 58.5·58.6-1):
 * 미리 보기를 읽고(그동안 다른 단추는 누를 수 없다) 답에 따라 "지울 수 없음" 경고창, 짧은 경고창(쓰는 레시피 없음), 확인 화면 중 하나.
 * 미리 보기 실패는 그 묶음 안 알림 줄이고 진동이 없다 (읽기라서).
 */
export function useIngredientActions(ingredient: IngredientDetailView | null) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<Busy | null>(null);
  const [deleteFailure, setDeleteFailure] = useState<string | null>(null);
  const [unitFailure, setUnitFailure] = useState<string | null>(null);
  // 빠르게 두 번 누르면 한 번만 (누를 수 없음 표시는 다음 그리기 때 반영된다)
  const working = useRef(false);

  function begin(next: Busy) {
    working.current = true;
    clearIngredientNotice();
    setDeleteFailure(null);
    setUnitFailure(null);
    setBusy(next);
  }

  function end() {
    working.current = false;
    setBusy(null);
  }

  /** 경고창에서 시작한 쓰기의 결과: 재료 화면에 남으면 실패 줄, 지웠거나 없는 재료면 목록으로 */
  function settle(
    result: PerformResult,
    setFailure: (text: string | null) => void,
  ) {
    end();
    if (result.kind === "leave") leaveTo(result.to);
    else setFailure(result.failure);
  }

  async function startDelete() {
    if (ingredient === null || working.current) return;
    begin("delete-check");
    const result = await fetchDeletePreview(ingredient.id);
    if (result.kind === "unexpected") {
      end();
      setDeleteFailure(PREVIEW_FAILED);
      return;
    }
    if (result.kind === "rejected") {
      settle(markDeletedElsewhere(queryClient), setDeleteFailure);
      return;
    }
    const preview = result.body.view;
    const name = preview.ingredient.name;
    if (preview.blockedBy.length > 0) {
      const text = blockedAlert(name, preview.blockedBy);
      Alert.alert(text.title, text.message, [
        { text: "확인", style: "cancel" },
      ]);
      end();
      return;
    }
    if (preview.recipes.length + preview.keptRecipes.length === 0) {
      const text = deleteNoUseAlert(
        name,
        preview.ingredient.isStaple,
        alsoDeletedItems(preview, false),
      );
      // 경고창이 떠 있는 동안 칸은 처리 중이 아니다. 다른 입력은 working이 막는다
      setBusy(null);
      Alert.alert(text.title, text.message, [
        { text: "취소", style: "cancel", onPress: () => end() },
        {
          text: "지우기",
          style: "destructive",
          onPress: async () => {
            setBusy("deleting");
            const outcome = await performDelete(queryClient, {
              id: preview.ingredient.id,
              name,
            });
            settle(outcome, setDeleteFailure);
          },
        },
      ]);
      return;
    }
    end();
    setPendingIngredientChange({ kind: "delete", preview });
    router.push("/settings/ingredient-change");
  }

  async function startUnit(to: IngredientUnit | null) {
    if (ingredient === null || working.current) return;
    begin("unit-check");
    const result = await fetchUnitPreview(ingredient.id, to);
    if (result.kind === "unexpected") {
      end();
      setUnitFailure(PREVIEW_FAILED);
      return;
    }
    if (result.kind === "rejected") {
      if (result.body.reason === "not_found") {
        settle(markDeletedElsewhere(queryClient), setUnitFailure);
      } else {
        end();
        setUnitFailure(PREVIEW_FAILED);
      }
      return;
    }
    const preview = result.body.view;
    if (preview.same) {
      // 옛 화면 등에서 같은 단위: 아무 일 없이 다시 읽기만 (58.6-1)
      end();
      void queryClient.invalidateQueries({ queryKey: ["ingredient-manage"] });
      return;
    }
    if (preview.recipes.length + preview.keptRecipes.length === 0) {
      const text = unitNoUseAlert(preview);
      setBusy(null);
      Alert.alert(text.title, text.message, [
        { text: "취소", style: "cancel", onPress: () => end() },
        {
          text: "바꾸기",
          style: text.destructive ? "destructive" : "default",
          onPress: async () => {
            setBusy("changing");
            const outcome = await performUnitChange(
              queryClient,
              { id: preview.ingredient.id, from: preview.from },
              preview.to,
              false,
            );
            settle(outcome, setUnitFailure);
          },
        },
      ]);
      return;
    }
    end();
    setPendingIngredientChange({ kind: "unit", preview });
    router.push("/settings/ingredient-change");
  }

  return {
    busy,
    deleteBusyLabel: busy === null ? null : (BUSY_LABEL[busy] ?? null),
    unitBusyLabel:
      busy === "unit-check"
        ? CHECKING
        : busy === "changing"
          ? "바꾸는 중…"
          : null,
    deleteFailure,
    unitFailure,
    startDelete,
    startUnit,
  };
}
