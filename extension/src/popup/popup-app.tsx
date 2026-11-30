import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import type {
  ActiveTabReply,
  ActiveTabStatus,
  PopupMessage,
} from "../messages.ts";
import { COUPANG_HOME_URL, popupContentFor } from "./popup-content.ts";

const STATUSES: readonly ActiveTabStatus[] = [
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
 * 작은 창 (design-v2 20.9, 20.13-1 ①): 제목, 본문, 주 버튼(쿠팡 열기 / 새로 고치기).
 * 서비스 워커에 지금 탭의 상태를 묻는다.
 */
export function PopupApp() {
  const [reply, setReply] = useState<ActiveTabReply | null>(null);

  useEffect(() => {
    const message: PopupMessage = { type: "getActiveTabStatus" };
    browser.runtime.sendMessage(message).then(
      (value: unknown) => setReply(asActiveTabReply(value)),
      () => setReply({ status: "not-coupang", tabId: null }),
    );
  }, []);

  if (reply === null) return null;
  const content = popupContentFor(reply.status);

  function act() {
    if (content.action === "open-coupang") {
      browser.tabs.create({ url: COUPANG_HOME_URL });
    } else if (content.action === "reload-tab" && reply?.tabId != null) {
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
    </main>
  );
}
