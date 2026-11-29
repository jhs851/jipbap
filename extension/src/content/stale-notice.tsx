import { AlertIcon } from "./icons/alert-icon.tsx";

type Props = { onRetry: () => void; onDismiss: () => void };

/** 결과 알림 자리의 실패 (design-v2 20.8 "서버를 읽지 못함, 기억한 목록이 있음", 1.11과 같은 문장) */
export function StaleNotice({ onRetry, onDismiss }: Props) {
  return (
    <div className="notice notice-danger" role="alert">
      <AlertIcon />
      <div className="notice-text">
        <p>
          새로 불러오지 못했습니다. 지금 보이는 목록은 마지막으로 불러온
          것입니다.
        </p>
        <button type="button" className="text-button" onClick={onRetry}>
          다시 시도
        </button>
      </div>
      <button
        type="button"
        className="notice-close"
        aria-label="알림 닫기"
        onClick={onDismiss}
      >
        ×
      </button>
    </div>
  );
}
