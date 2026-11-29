import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import type { ActiveTabStatus, PopupMessage } from "../messages.ts";
import { COUPANG_HOME_URL, popupContentFor } from "./popup-content.ts";

const STATUSES: readonly ActiveTabStatus[] = [
  "failed",
  "hidden",
  "not-coupang",
];

function isActiveTabStatus(value: unknown): value is ActiveTabStatus {
  return STATUSES.includes(value as ActiveTabStatus);
}

/** 작은 창 (design-v2 20.9): 제목, 본문, (쿠팡이 아닌 탭이면) 쿠팡 열기. 서비스 워커에 지금 탭의 상태를 묻는다 */
export function PopupApp() {
  const [status, setStatus] = useState<ActiveTabStatus | null>(null);

  useEffect(() => {
    const message: PopupMessage = { type: "getActiveTabStatus" };
    browser.runtime.sendMessage(message).then(
      (reply: unknown) =>
        setStatus(isActiveTabStatus(reply) ? reply : "not-coupang"),
      () => setStatus("not-coupang"),
    );
  }, []);

  if (status === null) return null;
  const content = popupContentFor(status);
  return (
    <main className="popup">
      <h1 className="popup-title">{content.title}</h1>
      <p className="popup-body">{content.body}</p>
      {content.openCoupang ? (
        <button
          type="button"
          className="popup-button"
          onClick={() => {
            browser.tabs.create({ url: COUPANG_HOME_URL });
            window.close();
          }}
        >
          쿠팡 열기
        </button>
      ) : null}
    </main>
  );
}
