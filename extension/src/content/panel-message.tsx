type Props = {
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
  role?: "alert";
};

/** 빈 화면·오류 화면 (design-v2 20.8): 제목, 본문, 단추(있으면). 위아래 32, 가운데 정렬 */
export function PanelMessage({ title, body, action, role }: Props) {
  return (
    <div className="message" role={role}>
      <p className="message-title">{title}</p>
      <p className="message-body">{body}</p>
      {action === undefined ? null : (
        <button type="button" className="retry-button" onClick={action.onPress}>
          {action.label}
        </button>
      )}
    </div>
  );
}
