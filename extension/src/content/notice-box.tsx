import type { ReactNode } from "react";
import { AlertIcon } from "./icons/alert-icon.tsx";
import { CheckCircleIcon } from "./icons/check-circle-icon.tsx";
import { CloseIcon } from "./icons/close-icon.tsx";
import type { NoticeTone } from "./notice-text.ts";

type Props = {
  tone: NoticeTone;
  text: string;
  onClose: () => void;
  /** 글 아래 글자 단추 (다시 시도 등) */
  children?: ReactNode;
};

/**
 * 판 맨 위 결과 알림 자리의 상자 (design-v2 20.7·20.8): 아이콘 16 + 8 + 글(13px), 종류별 옅은 바탕·테두리, 오른쪽 위 닫기.
 * 실패는 바로 읽히게(assertive), 나머지는 차례에 읽힌다(polite) (20.10).
 */
export function NoticeBox({ tone, text, onClose, children }: Props) {
  return (
    <div
      className={`notice notice-${tone}`}
      role={tone === "danger" ? "alert" : "status"}
      aria-live={tone === "danger" ? "assertive" : "polite"}
    >
      {tone === "ok" ? <CheckCircleIcon /> : <AlertIcon />}
      <div className="notice-text">
        <p>{text}</p>
        {children}
      </div>
      <button
        type="button"
        className="close-button"
        aria-label="알림 닫기"
        onClick={onClose}
      >
        <CloseIcon />
      </button>
    </div>
  );
}
