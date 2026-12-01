import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import type {
  ActiveTabReply,
  ActiveTabStatus,
  ConnectionState,
} from "../messages.ts";
import { ConnectForm } from "../ui/connect-form.tsx";
import {
  asConnectionState,
  connectionNoticeContent,
} from "../ui/connection-text.ts";
import { asPairReply } from "../ui/pairing-code.ts";
import { COUPANG_HOME_URL, popupContentFor } from "./popup-content.ts";
import { PopupNotice } from "./popup-notice.tsx";
import { PopupPaired } from "./popup-paired.tsx";
import { PopupUnpairRow } from "./popup-unpair-row.tsx";
import { sendPopupMessage } from "./send-popup-message.ts";

const STATUSES: readonly ActiveTabStatus[] = [
  "mounted",
  "failed",
  "hidden",
  "needs-reload",
  "not-coupang",
];

function asActiveTabReply(value: unknown): ActiveTabReply {
  if (
    typeof value === "object" &&
    value !== null &&
    "status" in value &&
    STATUSES.includes(value.status as ActiveTabStatus)
  ) {
    return value as ActiveTabReply;
  }
  return { status: "not-coupang", tabId: null };
}

/**
 * 작은 창 (design-v2 20.9, 20.13-1 ①, design-v3 35.3·35.5). 서비스 워커에 지금 탭의 상태와 연결을 묻는다.
 * - 연결 안 됨: 어느 탭에서든 연결 칸 (위에 끝남·끊음 알림).
 * - 방금 연결함: ✓ 연결했습니다 + 쿠팡 안내.
 * - 연결됨: 탭 상태의 안내(20.9) + 맨 아래 "앱과 연결됨 · 연결 끊기".
 */
export function PopupApp() {
  const [reply, setReply] = useState<ActiveTabReply | null>(null);
  const [connection, setConnection] = useState<ConnectionState | null>(null);
  const [justPaired, setJustPaired] = useState(false);

  useEffect(() => {
    sendPopupMessage({ type: "getActiveTabStatus" }).then((value) =>
      setReply(asActiveTabReply(value)),
    );
    sendPopupMessage({ type: "getConnection" }).then((value) =>
      // 답이 없으면 연결 칸을 보인다 (목록을 읽을 수 없는 상태와 같다)
      setConnection(
        asConnectionState(value) ?? { connected: false, notice: null },
      ),
    );
  }, []);

  if (reply === null || connection === null) return null;

  function openCoupang(url: string) {
    browser.tabs.create({ url });
    window.close();
  }

  async function unpair() {
    const next = asConnectionState(await sendPopupMessage({ type: "unpair" }));
    setConnection(next ?? { connected: false, notice: null });
  }

  if (justPaired) {
    return (
      <main className="popup">
        <PopupPaired
          onCoupang={reply.status !== "not-coupang"}
          onOpenCoupang={openCoupang}
        />
      </main>
    );
  }

  if (!connection.connected) {
    const notice =
      connection.notice === null
        ? null
        : connectionNoticeContent(connection.notice);
    return (
      <main className="popup">
        {notice === null ? null : (
          <PopupNotice tone={notice.tone} text={notice.text} />
        )}
        <ConnectForm
          onSubmit={async (code) =>
            asPairReply(await sendPopupMessage({ type: "pair", code }))
          }
          onPaired={() => setJustPaired(true)}
        />
      </main>
    );
  }

  const content = popupContentFor(reply.status);

  function act() {
    if (content.action === "open-coupang") {
      openCoupang(COUPANG_HOME_URL);
      return;
    }
    if (content.action === "reload-tab" && reply?.tabId != null) {
      browser.tabs.reload(reply.tabId);
    }
    window.close();
  }

  return (
    <main className="popup">
      <h1 className="popup-title">{content.title}</h1>
      <p className="popup-body">{content.body}</p>
      {content.action === null ? null : (
        <button type="button" className="popup-button" onClick={act}>
          {content.action === "open-coupang" ? "쿠팡 열기" : "새로 고치기"}
        </button>
      )}
      <PopupUnpairRow onUnpair={unpair} />
    </main>
  );
}
