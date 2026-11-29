import { createRoot } from "react-dom/client";
import { PopupApp } from "../../src/popup/popup-app.tsx";
import "../../src/ui/tokens.css";
import "../../src/popup/popup.css";

/** 도구 막대 아이콘의 작은 창 (design-v2 20.9). 목록이 붙은 쿠팡 탭에서는 뜨지 않는다 (src/background/tab-status.ts). */
const root = document.getElementById("root");
if (root !== null) createRoot(root).render(<PopupApp />);
