import { useState } from "react";
import { UnpairConfirm } from "../ui/unpair-confirm.tsx";

type Props = { onUnpair: () => Promise<void> };

/**
 * 연결된 상태의 작은 창 맨 아래 (design-v3 35.5): 16 아래 구분선, **앱과 연결됨** + 오른쪽 글자 단추 **연결 끊기**.
 * 누르면 그 자리에 확인 줄.
 */
export function PopupUnpairRow({ onUnpair }: Props) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="popup-unpair">
      {confirming ? (
        <UnpairConfirm
          onCancel={() => setConfirming(false)}
          onConfirm={onUnpair}
        />
      ) : (
        <div className="popup-unpair-line">
          <span>앱과 연결됨</span>
          <button
            type="button"
            className="popup-unpair-button"
            onClick={() => setConfirming(true)}
          >
            연결 끊기
          </button>
        </div>
      )}
    </div>
  );
}
