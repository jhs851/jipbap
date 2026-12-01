import type { ConnectionState, PairReply } from "../messages.ts";
import { ConnectForm } from "../ui/connect-form.tsx";
import { connectionNoticeContent } from "../ui/connection-text.ts";
import { NoticeBox } from "./notice-box.tsx";

type Props = {
  state: ConnectionState;
  /** 판이 접혀 있으면 연결 칸을 그리지 않는다 (넣던 값과 실패 글은 버린다, 35.3) */
  hidden: boolean;
  onSubmit: (code: string) => Promise<PairReply>;
  onPaired: () => void;
  onCloseNotice: () => void;
};

/**
 * 앱과 연결이 안 됐을 때의 판 (design-v3 35.3·35.4·35.5): 머리(20.3의 1번) 아래에 끝남·끊음 알림, 연결 칸.
 * 주 줄·개수 줄·모두 담기·목록은 없다.
 */
export function ConnectPanelBody({
  state,
  hidden,
  onSubmit,
  onPaired,
  onCloseNotice,
}: Props) {
  const notice =
    state.notice === null ? null : connectionNoticeContent(state.notice);
  return (
    <div className="scroll">
      {notice === null ? null : (
        <NoticeBox
          tone={notice.tone}
          text={notice.text}
          onClose={onCloseNotice}
        />
      )}
      <div className="connect-area">
        {hidden ? null : (
          <ConnectForm onSubmit={onSubmit} onPaired={onPaired} showNote />
        )}
      </div>
    </div>
  );
}
