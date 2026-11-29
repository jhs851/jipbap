import type { Ref } from "react";
import { ChevronIcon } from "./icons/chevron-icon.tsx";

type Props = { onCollapse: () => void; collapseRef?: Ref<HTMLButtonElement> };

/** 판의 머리 (design-v2 20.3 1번): 장보기 + 접기 단추 */
export function PanelHead({ onCollapse, collapseRef }: Props) {
  return (
    <div className="head">
      <h2 className="head-title">장보기</h2>
      <button
        ref={collapseRef}
        type="button"
        className="round-button"
        aria-label="목록 접기"
        onClick={onCollapse}
      >
        <ChevronIcon direction="right" size={16} />
      </button>
    </div>
  );
}
