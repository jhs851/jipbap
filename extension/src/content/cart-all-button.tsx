import { cartButtonLabel } from "./cart-run-text.ts";

type Props = {
  count: number;
  /** 대상이 0일 때 단추 아래 줄 (design-v2 20.13-3) */
  emptyReason: string | null;
  onPress: () => void;
};

/**
 * "모두 담기 ({n})" 단추 (design-v2 20.13-3 "단추"): 판 위 고정 영역, 개수 줄 아래. 대상이 0이면 누를 수 없고 아래에 이유.
 */
export function CartAllButton({ count, emptyReason, onPress }: Props) {
  return (
    <div className="cart-area">
      <button
        type="button"
        className="cart-button"
        disabled={count === 0}
        aria-describedby={emptyReason === null ? undefined : "cart-empty"}
        onClick={onPress}
      >
        {cartButtonLabel(count)}
      </button>
      {emptyReason === null ? null : (
        <p id="cart-empty" className="cart-empty">
          {emptyReason}
        </p>
      )}
    </div>
  );
}
