import type { Ref } from "react";
import { CartIcon } from "./icons/cart-icon.tsx";
import { summarizeShoppingList } from "./shopping-summary.ts";
import type { PanelView } from "./use-panel.ts";

type Props = {
  view: PanelView;
  /** 앱과 연결이 안 됨 (design-v3 35.4): 숫자 자리에 "연결" */
  needsConnect?: boolean;
  /** "모두 담기"가 도는 중이면 "{k}/{n}" (design-v2 20.13-3: 판을 접으면 손잡이에 보인다) */
  cartProgress?: string | null;
  onPress: () => void;
  ref?: Ref<HTMLButtonElement>;
};

/** 손잡이의 숫자 자리 (design-v2 20.2·20.8): 읽는 중 빈칸, 확정 식단 없음 `–`, 못 읽음 `!` */
function badgeOf(view: PanelView): { text: string; label: string } {
  if (view.kind === "loading") return { text: "", label: "" };
  if (view.kind === "unexpected")
    return { text: "!", label: ", 불러오지 못함" };
  const { list } = view.data.view;
  if (list === null) return { text: "–", label: ", 확정한 식단 없음" };
  const { buy } = summarizeShoppingList(list);
  return { text: String(buy), label: `, 살 것 ${buy}` };
}

/** 접힌 모양: 창 오른쪽 가장자리의 세로 탭 (design-v2 20.2 "손잡이") */
export function ShoppingHandle({
  view,
  needsConnect = false,
  cartProgress = null,
  onPress,
  ref,
}: Props) {
  const badge =
    cartProgress !== null
      ? { text: cartProgress, label: `, 담는 중 ${cartProgress}` }
      : needsConnect
        ? { text: "연결", label: ", 앱과 연결 필요" }
        : badgeOf(view);
  return (
    <button
      ref={ref}
      type="button"
      className="handle"
      aria-label={`장보기 목록 펼치기${badge.label}`}
      onClick={onPress}
    >
      <CartIcon />
      <span className="handle-label">장보기</span>
      <span className="handle-count">{badge.text}</span>
    </button>
  );
}
