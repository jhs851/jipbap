import { type KeyboardEvent, useEffect, useRef, useState } from "react";

type Props = {
  onCancel: () => void;
  /** 끊기. 끝나면 부품은 사라진다 (연결 칸으로 바뀐다) */
  onConfirm: () => Promise<void>;
};

/**
 * 연결 끊기 확인 줄 (design-v3 35.5, v2 20.6 지우기 확인과 같은 모양). 판 맨 아래와 작은 창이 같이 쓴다.
 * 열리면 초점이 취소로 간다. Esc는 확인 줄만 닫는다.
 */
export function UnpairConfirm({ onCancel, onConfirm }: Props) {
  const [busy, setBusy] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Escape" && !busy) {
      event.stopPropagation();
      onCancel();
    }
  }

  async function confirm() {
    setBusy(true);
    await onConfirm();
  }

  return (
    <div className="unpair-confirm">
      <p className="unpair-question">
        이 PC에서 연결을 끊을까요? 다시 쓰려면 앱에서 새 코드를 받아야 합니다.
      </p>
      <span className="unpair-buttons">
        <button
          ref={cancelRef}
          type="button"
          className="unpair-text-button"
          disabled={busy}
          onKeyDown={onKeyDown}
          onClick={onCancel}
        >
          취소
        </button>
        <button
          type="button"
          className="unpair-text-button unpair-danger"
          disabled={busy}
          onKeyDown={onKeyDown}
          onClick={confirm}
        >
          끊기
        </button>
      </span>
    </div>
  );
}
