import { useRef, useState } from "react";
import { cartProgressCount } from "./cart-run-text.ts";
import { HandleBubble } from "./handle-bubble.tsx";
import { noticeContent } from "./notice-text.ts";
import { ShoppingHandle } from "./shopping-handle.tsx";
import { ShoppingPanel } from "./shopping-panel.tsx";
import { useCartRun } from "./use-cart-run.ts";
import { usePanel } from "./use-panel.ts";

const TOO_NARROW =
  "창이 좁아 목록을 펼치지 않습니다. 창을 넓히거나 앱의 장보기 탭을 써 주세요.";

/**
 * 쿠팡 페이지 안에 끼워 넣는 것 전체 (design-v2 20.2): 접히면 손잡이, 펼치면 판.
 * - 처음 모양은 접힘. 펼치면 초점이 판의 접기 단추로, 접으면 손잡이로 간다.
 * - 말풍선은 늘 하나 (20.13-1 ②): 접힌 채 생긴 결과 알림(20.7), 또는 좁은 창에서 손잡이를 눌렀을 때의 안내(20.2).
 * - 손잡이를 누르면 늘 펼친다. 말풍선은 사라지고 같은 결과 알림이 판 맨 위에 있다. 좁은 창이면 "창이 좁아…"가 말풍선을 바꾼다.
 */
export function ShoppingOverlay() {
  const panel = usePanel();
  const cartRun = useCartRun();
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
    requestAnimationFrame(() => collapseRef.current?.focus());
  }

  function collapse() {
    panel.setExpanded(false);
    requestAnimationFrame(() => handleRef.current?.focus());
  }

  const bubble = narrowBubble
    ? { text: TOO_NARROW, close: () => setNarrowBubble(false) }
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
            cartProgress={cartProgress}
            onPress={expand}
            ref={handleRef}
          />
        </div>
      )}
      <ShoppingPanel
        panel={panel}
        hidden={!panel.expanded}
        onCollapse={collapse}
        collapseRef={collapseRef}
      />
    </div>
  );
}
