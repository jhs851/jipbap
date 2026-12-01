/**
 * 앱과의 연결 (design-v3 35.3~35.5). 서비스 워커에 묻고, 다른 탭·작은 창에서 바뀌면 서비스 워커의 알림
 * (`connectionChanged`)으로 다시 묻는다. 콘텐츠 스크립트는 토큰 저장소를 읽지 못한다 (stack-v2 E.12).
 */
import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import {
  type ConnectionState,
  isTabMessage,
  type PairReply,
} from "../messages.ts";
import { asConnectionState } from "../ui/connection-text.ts";
import { asPairReply } from "../ui/pairing-code.ts";
import { sendToBackground } from "./send-to-background.ts";

export type Connection = {
  /** 아직 모르면 null */
  state: ConnectionState | null;
  refresh: () => void;
  pair: (code: string) => Promise<PairReply>;
  unpair: () => Promise<void>;
  closeNotice: () => void;
};

export function useConnection(): Connection {
  const [state, setState] = useState<ConnectionState | null>(null);

  function refresh() {
    sendToBackground({ type: "getConnection" }).then((reply) => {
      const next = asConnectionState(reply);
      if (next !== null) setState(next);
    });
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: 붙은 직후 한 번. refresh는 setter만 쓴다
  useEffect(() => {
    refresh();
    const onMessage = (message: unknown) => {
      if (isTabMessage(message) && message.type === "connectionChanged") {
        refresh();
      }
    };
    browser.runtime.onMessage.addListener(onMessage);
    return () => browser.runtime.onMessage.removeListener(onMessage);
  }, []);

  return {
    state,
    refresh,
    pair: async (code) => {
      const reply = asPairReply(await sendToBackground({ type: "pair", code }));
      if (reply.kind === "paired") refresh();
      return reply;
    },
    unpair: async () => {
      const next = asConnectionState(
        await sendToBackground({ type: "unpair" }),
      );
      if (next !== null) setState(next);
      else refresh();
    },
    closeNotice: () => {
      setState((current) =>
        current === null ? null : { ...current, notice: null },
      );
      sendToBackground({ type: "closeConnectionNotice" });
    },
  };
}
