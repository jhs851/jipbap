import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { CartTargets } from "../cart-targets.ts";
import {
  CART_WARNING,
  cartConfirmTitle,
  cartExcludedLine,
  cartItemLine,
} from "./cart-run-text.ts";
import { AlertIcon } from "./icons/alert-icon.tsx";

type Props = {
  targets: CartTargets;
  onCancel: () => void;
  /** 담기 시작. 끝나면(시작했든 못 했든) 부르는 쪽이 이 상자를 닫는다 */
  onStart: () => Promise<void>;
};

/**
 * "모두 담기" 누르기 전 확인 (design-v2 20.13-3): 판의 품목 목록 자리를 덮는다.
 * 무엇이 몇 개로 담기는지, 빠지는 품목, 주의를 보이고 취소 / 담기 시작. 품목 목록은 최대 6줄 높이, 넘치면 이 목록 안에서 스크롤. 처음 초점은 취소 (쿠팡 계정에 실제로 담기는 일이라).
 */
export function CartConfirm({ targets, onCancel, onStart }: Props) {
  const [starting, setStarting] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const excludedLine = cartExcludedLine(targets.excluded, true);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  // Esc는 이 상자부터 닫는다 (판 접기까지 가지 않게, 20.10)
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && !starting) {
      event.stopPropagation();
      onCancel();
    }
  }

  async function start() {
    setStarting(true);
    await onStart();
  }

  return (
    <section
      className="cart-confirm"
      aria-labelledby="cart-confirm-title"
      onKeyDown={onKeyDown}
    >
      <h3 id="cart-confirm-title" className="cart-confirm-title">
        {cartConfirmTitle(targets.targets.length)}
      </h3>
      <ul
        className="cart-list cart-confirm-items"
        aria-label="담을 품목"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: 안에서 스크롤하는 목록은 키보드로 스크롤할 수 있어야 한다
        tabIndex={0}
      >
        {targets.targets.map((target) => (
          <li key={target.ingredientId}>
            {cartItemLine(target.name, target.quantity, target.unit)}
          </li>
        ))}
      </ul>
      {excludedLine === null ? null : (
        <p className="cart-note">{excludedLine}</p>
      )}
      <p className="cart-warning">
        <AlertIcon />
        <span>{CART_WARNING}</span>
      </p>
      <div className="cart-buttons">
        <button
          ref={cancelRef}
          type="button"
          className="cart-box-button"
          disabled={starting}
          onClick={onCancel}
        >
          취소
        </button>
        <button
          type="button"
          className="cart-box-button cart-box-primary"
          disabled={starting}
          onClick={start}
        >
          담기 시작
        </button>
      </div>
    </section>
  );
}
