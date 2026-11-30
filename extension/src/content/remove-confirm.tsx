import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { useItemActions } from "./item-actions-context.ts";

type Props = { item: ShoppingItemView; onClose: () => void };

/**
 * 저장한 상품 지우기 확인 줄 (design-v2 20.6): 그 줄의 둘째 줄 자리에 "저장한 상품을 지울까요?" + 취소 · 지우기.
 * 한 번 더 묻는 이유: 상품을 찾아 저장하는 데 손이 들었고, 지우면 다시 찾아야 한다.
 */
export function RemoveConfirm({ item, onClose }: Props) {
  const actions = useItemActions();
  const [failed, setFailed] = useState(false);
  const [removing, setRemoving] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  async function remove() {
    setRemoving(true);
    setFailed(false);
    const result = await actions.removeProduct(item.ingredientId);
    setRemoving(false);
    if (result.kind === "removed") onClose();
    else setFailed(true);
  }

  // Esc는 확인 줄부터 닫는다 (판 접기까지 가지 않게, 20.10). 초점은 늘 두 단추 중 하나에 있다.
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Escape" && !removing) {
      event.stopPropagation();
      onClose();
    }
  }

  return (
    <div className="remove-confirm">
      <div className="remove-line">
        <span>저장한 상품을 지울까요?</span>
        <span className="remove-buttons">
          <button
            ref={cancelRef}
            type="button"
            className="small-text-button"
            disabled={removing}
            onKeyDown={onKeyDown}
            onClick={onClose}
          >
            취소
          </button>
          <button
            type="button"
            className="small-text-button danger-text"
            disabled={removing}
            onKeyDown={onKeyDown}
            onClick={remove}
          >
            지우기
          </button>
        </span>
      </div>
      {failed ? (
        <p className="form-error" role="alert">
          지우지 못했습니다. 잠시 뒤 다시 시도해 주세요.
        </p>
      ) : null}
    </div>
  );
}
