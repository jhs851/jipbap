import type { CartRunView } from "../messages.ts";
import { CartResultRow } from "./cart-result-row.tsx";
import {
  cartExcludedLine,
  cartResultTitle,
  cartTally,
} from "./cart-run-text.ts";

type Props = {
  run: CartRunView;
  /** 지금 다시 담을 수 있는 품목이 있다 ("남은 품목 담기") */
  canRetry: boolean;
  onOpenCart: () => void;
  onRetry: () => void;
  onClose: () => void;
};

/**
 * "모두 담기" 결과 상자 (design-v2 20.13-3 "결과 목록"): 끝까지 돌았을 때, 실패로 멈췄을 때, 멈췄을 때 같은 모양.
 * 첫 줄 "{k}개 담음 · {f}개 실패 · {r}개 남음", 품목마다 상태, 빠진 품목(F2-41 1번), 단추 장바구니 보기 · 남은 품목 담기 · 닫기.
 * 모두 담았으면 첫 줄이 ok 색과 ✓. 저절로 장바구니로 옮기지 않는다.
 */
export function CartResult({
  run,
  canRetry,
  onOpenCart,
  onRetry,
  onClose,
}: Props) {
  const tally = cartTally(run);
  const allAdded = tally.failed === 0 && tally.remaining === 0;
  const excludedLine = cartExcludedLine(run.excluded, false);
  return (
    <section
      className="cart-area cart-box"
      aria-labelledby="cart-result-title"
      role={tally.failed > 0 ? "alert" : "status"}
    >
      <p
        id="cart-result-title"
        className={
          allAdded ? "cart-box-title cart-all-added" : "cart-box-title"
        }
      >
        {allAdded ? "✓ " : ""}
        {cartResultTitle(tally)}
      </p>
      <ul className="cart-result-rows">
        {run.items.map((item) => (
          <CartResultRow key={item.ingredientId} item={item} />
        ))}
      </ul>
      {excludedLine === null ? null : (
        <p className="cart-note">{excludedLine}</p>
      )}
      <div className="cart-buttons">
        <button
          type="button"
          className="cart-box-button cart-box-primary"
          onClick={onOpenCart}
        >
          장바구니 보기
        </button>
        {canRetry ? (
          <button type="button" className="cart-box-button" onClick={onRetry}>
            남은 품목 담기
          </button>
        ) : null}
        <button type="button" className="cart-box-button" onClick={onClose}>
          닫기
        </button>
      </div>
    </section>
  );
}
