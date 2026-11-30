import type { CartRunView } from "../messages.ts";
import { cartAmountText, cartProgressCount } from "./cart-run-text.ts";

type Props = { run: CartRunView; onStop: () => void };

/**
 * "모두 담기" 진행 상자 (design-v2 20.13-3 "진행"): 단추 자리에 "담는 중 {k} / {n}" + 멈추기, 지금 품목, 진행 막대.
 * 품목이 바뀔 때마다 "{k} / {n}, {품목}"을 읽는다 (polite). 멈추기를 누르면 "멈추는 중…".
 */
export function CartProgress({ run, onStop }: Props) {
  const item = run.items[run.index];
  const count = cartProgressCount(run);
  const stopping = run.state === "stopping";
  const width = `${(Math.min(run.index + 1, run.items.length) / run.items.length) * 100}%`;
  return (
    <div className="cart-area cart-box">
      <div className="cart-progress-head">
        <p className="cart-box-title">담는 중 {count}</p>
        <button
          type="button"
          className="cart-stop"
          disabled={stopping}
          onClick={onStop}
        >
          {stopping ? "멈추는 중…" : "멈추기"}
        </button>
      </div>
      {item === undefined ? null : (
        <p className="cart-progress-item">
          {`${item.name} · ${cartAmountText(item.quantity, item.unit, item.bundle)}`}
        </p>
      )}
      <div className="cart-bar" aria-hidden="true">
        <div className="cart-bar-fill" style={{ width }} />
      </div>
      <p className="visually-hidden" aria-live="polite">
        {item === undefined ? "" : `${count}, ${item.name}`}
      </p>
    </div>
  );
}
