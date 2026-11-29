import { useRef, useState } from "react";
import { HandleBubble } from "./handle-bubble.tsx";
import { ShoppingHandle } from "./shopping-handle.tsx";
import { ShoppingPanel } from "./shopping-panel.tsx";
import { usePanel } from "./use-panel.ts";

const TOO_NARROW =
  "창이 좁아 목록을 펼치지 않습니다. 창을 넓히거나 앱의 장보기 탭을 써 주세요.";

/**
 * 쿠팡 페이지 안에 끼워 넣는 것 전체 (design-v2 20.2): 접히면 손잡이, 펼치면 판.
 * 처음 모양은 접힘. 좁은 창(`ext.minWidth` 미만)에서는 손잡이만이고, 누르면 말풍선으로 알린다.
 * 펼치면 초점이 판의 접기 단추로, 접으면 손잡이로 간다.
 */
export function ShoppingOverlay() {
  const panel = usePanel();
  const [bubble, setBubble] = useState<string | null>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const collapseRef = useRef<HTMLButtonElement>(null);

  function expand() {
    if (panel.tooNarrow) {
      setBubble(bubble === null ? TOO_NARROW : null);
      return;
    }
    setBubble(null);
    panel.setExpanded(true);
    requestAnimationFrame(() => collapseRef.current?.focus());
  }

  function collapse() {
    panel.setExpanded(false);
    requestAnimationFrame(() => handleRef.current?.focus());
  }

  return (
    <div className="overlay">
      {panel.expanded ? null : (
        <div className="handle-area">
          {bubble === null ? null : <HandleBubble text={bubble} />}
          <ShoppingHandle view={panel.view} onPress={expand} ref={handleRef} />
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
