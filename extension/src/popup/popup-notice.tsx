type Props = { tone: "ok" | "warn"; text: string };

/**
 * 작은 창의 연결 칸 위 알림 (design-v3 35.5 "이 PC에서 연결을 끊었습니다." 등). 판의 결과 알림(20.7)과 같은 모양이고
 * 닫기 단추는 없다 (창을 닫으면 사라진다).
 */
export function PopupNotice({ tone, text }: Props) {
  return (
    <p className={`popup-notice popup-notice-${tone}`} role="status">
      {text}
    </p>
  );
}
