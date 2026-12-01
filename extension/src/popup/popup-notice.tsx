import { AlertIcon } from "../content/icons/alert-icon.tsx";
import { CheckCircleIcon } from "../content/icons/check-circle-icon.tsx";

type Props = { tone: "ok" | "warn"; text: string };

/**
 * 작은 창의 연결 칸 위 알림 (design-v3 35.5 "이 PC에서 연결을 끊었습니다." 등). 판의 결과 알림(20.7)과 같은 모양
 * (아이콘 16 + 8 + 글, 완료는 체크 동그라미, 그 밖은 `AlertIcon`)이고 닫기 단추는 없다 (창을 닫으면 사라진다).
 */
export function PopupNotice({ tone, text }: Props) {
  return (
    <div className={`popup-notice popup-notice-${tone}`} role="status">
      {tone === "ok" ? <CheckCircleIcon /> : <AlertIcon />}
      <p className="popup-notice-text">{text}</p>
    </div>
  );
}
