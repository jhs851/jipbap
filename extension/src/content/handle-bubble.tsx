import { CloseIcon } from "./icons/close-icon.tsx";

type Props = { text: string; onClose: () => void };

/**
 * 손잡이 왼쪽의 말풍선 (design-v2 20.2 좁은 창, 20.7 접힌 채 결과, 20.13-1 ②). 손잡이를 가리키는 꼬리가 있다.
 * 오른쪽 위 닫기 단추와 (그 단추에 초점이 있을 때) Esc로 닫는다. 쿠팡 페이지의 다른 곳을 눌러도 닫히지 않는다.
 */
export function HandleBubble({ text, onClose }: Props) {
  return (
    <div className="bubble" role="status">
      <p className="bubble-text">{text}</p>
      <button
        type="button"
        className="close-button"
        aria-label="알림 닫기"
        onClick={onClose}
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
      >
        <CloseIcon />
      </button>
    </div>
  );
}
