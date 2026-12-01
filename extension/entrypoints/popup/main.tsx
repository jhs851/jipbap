import { createRoot } from "react-dom/client";
import { PopupApp } from "../../src/popup/popup-app.tsx";
import "../../src/ui/tokens.css";
import "../../src/ui/connect-form.css";
import "../../src/popup/popup.css";

/** 도구 막대 아이콘의 작은 창 (design-v2 20.9). 목록이 붙은 쿠팡 탭에서는 앱과 연결된 동안 뜨지 않는다 (src/background/tab-status.ts, design-v3 35.3). */
const root = document.getElementById("root");
if (root !== null) createRoot(root).render(<PopupApp />);
