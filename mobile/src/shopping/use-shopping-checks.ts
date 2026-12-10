import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type {
  ShoppingItemView,
  ShoppingListView,
} from "../../../domain/shopping-list-view.ts";
import { refusalMessage, SAVE_FAILED } from "../plan/plan-messages";
import { haptic } from "../theme/tokens";
import { saveShoppingCheck } from "./save-shopping-check";
import {
  type ShoppingListData,
  shoppingListQueryKey,
} from "./use-shopping-list";

/** 과거 주 체크가 거절됐을 때 (3.6). 2.9의 past_week 문구와 다른 문장이다 */
const PAST_WEEK_CHECK = "지난 주의 목록은 보기 전용이라 바꿀 수 없습니다.";

function withCheck(
  view: ShoppingListView,
  ingredientId: number,
  haveAtHome: boolean,
): ShoppingListView {
  if (view.list === null) return view;
  return {
    ...view,
    list: {
      categories: view.list.categories.map((category) => ({
        ...category,
        items: category.items.map((item) =>
          item.ingredientId === ingredientId ? { ...item, haveAtHome } : item,
        ),
      })),
    },
  };
}

/**
 * "집에 있음" 체크 (docs/design-v2.md 3.5).
 * - 누르면 서버를 기다리지 않고 바로 옮겨 보이고 진동 light. 잠그지 않는다.
 * - 품목마다 쓰기를 하나씩 보낸다: 앞 요청이 끝났을 때 마지막에 누른 값이 다르면 그 값만 다시 보낸다
 *   (앱의 fetch는 줄을 세우지 않는다, api-v2 5.2, stack-v2 F.9).
 * - 실패하면 원래 자리와 상태로 돌아가고 그 칸 안에 실패 알림, 진동 error.
 */
export function useShoppingChecks(weekStart: string) {
  const queryClient = useQueryClient();
  // 서버에 아직 반영되지 않은, 화면에 먼저 보이는 값
  const [pending, setPending] = useState<Record<number, boolean>>({});
  const [notices, setNotices] = useState<Record<number, string>>({});
  const sending = useRef(new Set<number>());
  const wanted = useRef(new Map<number, boolean>());

  function settle(ingredientId: number) {
    wanted.current.delete(ingredientId);
    setPending((current) => {
      const { [ingredientId]: _done, ...rest } = current;
      return rest;
    });
  }

  async function send(ingredientId: number, haveAtHome: boolean) {
    sending.current.add(ingredientId);
    const outcome = await saveShoppingCheck(
      weekStart,
      ingredientId,
      haveAtHome,
    );
    sending.current.delete(ingredientId);

    if (outcome.kind !== "success") {
      settle(ingredientId);
      setNotices((current) => ({
        ...current,
        [ingredientId]:
          outcome.kind === "unexpected"
            ? SAVE_FAILED
            : outcome.body.reason === "past_week"
              ? PAST_WEEK_CHECK
              : refusalMessage(outcome.body.reason),
      }));
      // 시간 초과 등이면 서버에서는 저장됐을 수도 있어 목록을 조용히 다시 읽는다 (1.17)
      if (outcome.kind === "unexpected") {
        queryClient.invalidateQueries({ queryKey: ["shopping-list"] });
      }
      haptic.error();
      return;
    }
    queryClient.setQueryData<ShoppingListData>(
      shoppingListQueryKey(weekStart),
      (data) =>
        data === undefined
          ? data
          : { ...data, view: withCheck(data.view, ingredientId, haveAtHome) },
    );
    const latest = wanted.current.get(ingredientId);
    if (latest !== undefined && latest !== haveAtHome) {
      await send(ingredientId, latest);
      return;
    }
    settle(ingredientId);
    setNotices((current) => {
      const { [ingredientId]: _cleared, ...rest } = current;
      return rest;
    });
  }

  function haveAtHomeOf(item: ShoppingItemView): boolean {
    return pending[item.ingredientId] ?? item.haveAtHome;
  }

  return {
    haveAtHomeOf,
    noticeOf: (ingredientId: number) => notices[ingredientId] ?? null,
    clearNotices: () => setNotices({}),
    toggle: (item: ShoppingItemView) => {
      const next = !haveAtHomeOf(item);
      haptic.light();
      wanted.current.set(item.ingredientId, next);
      setPending((current) => ({ ...current, [item.ingredientId]: next }));
      if (!sending.current.has(item.ingredientId)) {
        send(item.ingredientId, next);
      }
    },
  };
}
