import type { CartRunItem } from "../messages.ts";
import {
  cartAmountText,
  cartFailText,
  cartRemainText,
} from "./cart-run-text.ts";

type Props = { item: CartRunItem };

/**
 * 결과 목록의 줄 (design-v2 20.13-3 표): 앞 표시(글자·색) + 품목 + 이유. 색만으로 가르지 않도록 글자를 앞에 둔다.
 * 담음은 실제 담은 모양 "{품목} · {4}개" / 묶음이면 "{품목} · {4}개 묶음 1개" (20.13-3 "묶음 옵션").
 */
export function CartResultRow({ item }: Props) {
  const { outcome } = item;
  const [mark, tone, reason] =
    outcome?.kind === "added"
      ? ([
          "✓",
          "ok",
          `· ${cartAmountText(item.quantity, item.unit, item.bundle)}`,
        ] as const)
      : outcome?.kind === "failed"
        ? ([
            "!",
            "danger",
            cartFailText(outcome.reason, item.quantity, item.bundle),
          ] as const)
        : ([
            "–",
            "muted",
            cartRemainText(outcome?.reason ?? "stopped"),
          ] as const);
  return (
    <li
      className={
        outcome?.kind === "failed"
          ? "cart-result-row cart-result-failed"
          : "cart-result-row"
      }
    >
      <span className={`cart-mark cart-mark-${tone}`} aria-hidden="true">
        {mark}
      </span>
      <span className="cart-result-text">
        <span className="cart-result-name">{item.name}</span> {reason}
      </span>
    </li>
  );
}
