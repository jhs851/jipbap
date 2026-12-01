import { useState } from "react";
import { UnpairConfirm } from "../ui/unpair-confirm.tsx";

type Props = {
  /** "모두 담기" 진행 중에는 누를 수 없다 */
  disabled: boolean;
  onUnpair: () => Promise<void>;
};

/** 판 맨 아래 글자 단추 "이 PC에서 연결 끊기"와 그 확인 줄 (design-v3 35.5, v2 20.3의 7-1번) */
export function UnpairButton({ disabled, onUnpair }: Props) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="unpair-area">
      {confirming && !disabled ? (
        <UnpairConfirm
          onCancel={() => setConfirming(false)}
          onConfirm={onUnpair}
        />
      ) : (
        <button
          type="button"
          className="unpair-button"
          disabled={disabled}
          onClick={() => setConfirming(true)}
        >
          이 PC에서 연결 끊기
        </button>
      )}
    </div>
  );
}
