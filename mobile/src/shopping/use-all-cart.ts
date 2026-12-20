import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AccessibilityInfo } from "react-native";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import {
  type AllCartEntry,
  allCartEntryOf,
} from "../coupang-webview/all-cart-entry";
import { askAutoCartConsent } from "../coupang-webview/auto-cart-consent-flow";
import { readCartedToday } from "../coupang-webview/carted-today-storage";
import { haptic } from "../theme/tokens";
import type { NoticeKind } from "../ui/notice-line";
import { ALL_CART } from "./all-cart-messages";
import {
  fetchShoppingList,
  type ShoppingListData,
  shoppingListQueryKey,
} from "./use-shopping-list";

type AllCartNotice = {
  kind: NoticeKind;
  text: string;
  /** 단추 아래(읽기 실패) 또는 머리말 아래(꺼짐) */
  place: "below-button" | "below-header";
};

/** 장보기 목록의 모든 품목 (분류 순서대로) */
export function itemsOf(data: ShoppingListData): readonly ShoppingItemView[] {
  return data.view.list?.categories.flatMap((category) => category.items) ?? [];
}

/**
 * 장보기의 "모두 담기" (design-v3 54.2 "누르면", F3-48 1번·F3-49 1번).
 * 누르면 장보기를 한 번 다시 읽고 그 결과로 가른다: 동의 없음 → 동의 시트(54.3), 켜짐·대상(n) 또는 재고 확인 줄(m) 있음 → 담기 시작(`onStart`),
 * 켜짐·n = 0·m = 0 → 단추가 0 모양으로 바뀜, 꺼짐 → 알림, 읽기 실패 → 단추 아래 실패 알림.
 * 다시 읽기는 목록 쿼리를 오류 상태로 만들지 않게 직접 부르고, 성공하면 캐시에 넣는다(머리의 "새로 불러오지 못함"과 겹치지 않게).
 */
export function useAllCart(input: {
  data: ShoppingListData | undefined;
  haveAtHomeOf: (item: ShoppingItemView) => boolean;
  /** 켜짐·대상 또는 재고 확인 줄 있음: 다시 읽은 장보기와 그 대상·재고 확인 줄로 담는 화면을 연다 (54.4, 바-11) */
  onStart: (
    targets: readonly ShoppingItemView[],
    stockTargets: readonly ShoppingItemView[],
    fresh: ShoppingListData,
  ) => void;
}) {
  const { data, haveAtHomeOf, onStart } = input;
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<AllCartNotice | null>(null);

  function entryOf(current: ShoppingListData): AllCartEntry {
    if (current.view.list === null || current.view.period === "past") {
      return { kind: "none" };
    }
    return allCartEntryOf({
      autoCart: current.autoCart,
      items: itemsOf(current),
      haveAtHomeOf,
      cartedToday: readCartedToday(current.view.today),
    });
  }

  async function reread(): Promise<ShoppingListData | null> {
    if (data === undefined) return null;
    setBusy(true);
    try {
      const fresh = await fetchShoppingList(data.view.weekStart);
      queryClient.setQueryData(
        shoppingListQueryKey(data.view.weekStart),
        fresh,
      );
      return fresh;
    } catch {
      return null;
    } finally {
      setBusy(false);
    }
  }

  function readFailed() {
    haptic.error();
    setNotice({
      kind: "failure",
      text: ALL_CART.readFailed,
      place: "below-button",
    });
  }

  async function proceed(fresh: ShoppingListData, afterConsent: boolean) {
    const entry = entryOf(fresh);
    if (entry.kind === "none") {
      setNotice({
        kind: "notice",
        text: ALL_CART.turnedOff,
        place: "below-header",
      });
      return;
    }
    if (entry.kind === "consent") {
      // 동의 뒤에도 동의 없음이면 다시 묻지 않는다(서버가 아직 반영하지 않은 드문 경우, 다음 누름에서 묻는다)
      if (afterConsent) return;
      const outcome = await askAutoCartConsent(entry.serverVersion);
      if (outcome === "declined") return;
      const again = await reread();
      if (again === null) {
        readFailed();
        return;
      }
      await proceed(again, true);
      return;
    }
    if (entry.targets.length > 0 || entry.stockTargets.length > 0) {
      onStart(entry.targets, entry.stockTargets, fresh);
      return;
    }
    if (entry.empty !== null) {
      AccessibilityInfo.announceForAccessibility(ALL_CART.empty[entry.empty]);
    }
  }

  async function press() {
    if (busy) return;
    setNotice(null);
    const fresh = await reread();
    if (fresh === null) {
      readFailed();
      return;
    }
    await proceed(fresh, false);
  }

  return {
    entry: data === undefined ? ({ kind: "none" } as const) : entryOf(data),
    busy,
    notice,
    clearNotice: () => setNotice(null),
    press,
  };
}
