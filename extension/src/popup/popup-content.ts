/** 작은 창의 글 (design-v2 20.9, 20.13-1 ①). 탭의 상태마다 하나 */
import type { ActiveTabStatus } from "../messages.ts";

export type PopupContent = {
  title: string;
  body: string;
  /** 주 버튼: "쿠팡 열기"(쿠팡이 아닌 탭) / "새로 고치기"(목록이 아직 붙지 않은 쿠팡 탭, 20.13-1 ①) / 없음 */
  action: "open-coupang" | "reload-tab" | null;
};

export const COUPANG_HOME_URL = "https://www.coupang.com/";

export function popupContentFor(status: ActiveTabStatus): PopupContent {
  switch (status) {
    // 목록이 붙은 쿠팡 탭: 연결된 뒤에는 이 창이 뜨지 않는다 (아이콘이 판을 펴고 접는다). 연결한 직후 창이 아직 열려 있을 때뿐
    case "mounted":
      return {
        title: "쿠팡에서 보입니다",
        body: "오른쪽의 장보기 손잡이를 눌러 목록을 보세요.",
        action: null,
      };
    case "failed":
      return {
        title: "쿠팡 화면에 목록을 붙이지 못했습니다",
        body: "쿠팡 화면이 바뀌었을 수 있습니다. 이번에는 앱의 장보기 탭에서 쿠팡 링크로 장을 봐 주세요. 확장은 쿠팡 화면을 바꾸지 않았습니다.",
        action: null,
      };
    case "hidden":
      return {
        title: "이 화면에서는 목록을 숨깁니다",
        body: "결제·로그인 화면에는 장보기 목록을 붙이지 않습니다.",
        action: null,
      };
    case "needs-reload":
      return {
        title: "이 탭을 새로 고쳐 주세요",
        body: "확장을 켜기 전에 연 쿠팡 탭이라 목록이 아직 붙지 않았습니다. 새로 고치면 오른쪽에 장보기 목록 손잡이가 보입니다.",
        action: "reload-tab",
      };
    case "not-coupang":
      return {
        title: "쿠팡에서 보입니다",
        body: "쿠팡(www.coupang.com)을 열면 오른쪽에 장보기 목록 손잡이가 보입니다.",
        action: "open-coupang",
      };
  }
}
