import { useRef, useState } from "react";
import { CONNECTION_ENDED_BUBBLE } from "../ui/connection-text.ts";
import { cartProgressCount } from "./cart-run-text.ts";
import { HandleBubble } from "./handle-bubble.tsx";
import { noticeContent } from "./notice-text.ts";
import { ShoppingHandle } from "./shopping-handle.tsx";
import { ShoppingPanel } from "./shopping-panel.tsx";
import { useCartRun } from "./use-cart-run.ts";
import { useConnection } from "./use-connection.ts";
import { usePanel } from "./use-panel.ts";

const TOO_NARROW =
  "창이 좁아 목록을 펼치지 않습니다. 창을 넓히거나 앱의 장보기 탭을 써 주세요.";
/** 앱과 연결이 안 됐는데 창이 좁을 때 (design-v3 35.4) */
const TOO_NARROW_TO_CONNECT =
  "도구 막대의 집밥 아이콘을 눌러 앱과 연결해 주세요.";

/**
 * 쿠팡 페이지 안에 끼워 넣는 것 전체 (design-v2 20.2): 접히면 손잡이, 펼치면 판.
 * - 처음 모양은 접힘. 펼치면 초점이 판의 접기 단추로, 접으면 손잡이로 간다.
 * - 말풍선은 늘 하나 (20.13-1 ②): 접힌 채 생긴 결과 알림(20.7), 또는 좁은 창에서 손잡이를 눌렀을 때의 안내(20.2).
 * - 손잡이를 누르면 늘 펼친다. 말풍선은 사라지고 같은 결과 알림이 판 맨 위에 있다. 좁은 창이면 "창이 좁아…"가 말풍선을 바꾼다.
 * - (v3) 앱과 연결이 안 됐으면 손잡이에 "연결", 판에 연결 칸 (design-v3 35.3·35.4). 연결이 끝났을 때 "모두 담기"가 있으면
 *   (진행 중이거나 결과 상자) 그 상자를 닫을 때까지 판을 바꾸지 않는다 (35.4).
 */
export function ShoppingOverlay() {
  const connection = useConnection();
  const connected = connection.state?.connected ?? null;
  const panel = usePanel({ connected, onSignedOut: connection.refresh });
  const cartRun = useCartRun();
  const needsConnect = connected === false && cartRun === null;
  const cartProgress =
    cartRun !== null && cartRun.state !== "finished"
      ? cartProgressCount(cartRun).replaceAll(" ", "")
      : null;
  const [narrowBubble, setNarrowBubble] = useState(false);
  const handleRef = useRef<HTMLButtonElement>(null);
  const collapseRef = useRef<HTMLButtonElement>(null);

  function expand() {
    if (panel.tooNarrow) {
      setNarrowBubble(true);
      return;
    }
    setNarrowBubble(false);
    panel.setExpanded(true);
    // 연결 칸이면 칸이 스스로 초점을 받는다 (35.3)
    if (!needsConnect)
      requestAnimationFrame(() => collapseRef.current?.focus());
  }

  function collapse() {
    panel.setExpanded(false);
    requestAnimationFrame(() => handleRef.current?.focus());
  }

  const bubble = narrowBubble
    ? {
        text: needsConnect ? TOO_NARROW_TO_CONNECT : TOO_NARROW,
        close: () => setNarrowBubble(false),
      }
    : needsConnect
      ? connection.state?.notice === "ended"
        ? { text: CONNECTION_ENDED_BUBBLE, close: connection.closeNotice }
        : null
      : panel.notice !== null
        ? { text: noticeContent(panel.notice).text, close: panel.closeNotice }
        : null;

  return (
    <div className="overlay">
      {panel.expanded ? null : (
        <div className="handle-area">
          {bubble === null ? null : (
            <HandleBubble text={bubble.text} onClose={bubble.close} />
          )}
          <ShoppingHandle
            view={panel.view}
            needsConnect={needsConnect}
            cartProgress={cartProgress}
            onPress={expand}
            ref={handleRef}
          />
        </div>
      )}
      <ShoppingPanel
        panel={panel}
        connection={connection}
        needsConnect={needsConnect}
        hidden={!panel.expanded}
        onCollapse={collapse}
        collapseRef={collapseRef}
      />
    </div>
  );
}
