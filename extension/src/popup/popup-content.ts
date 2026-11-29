/** 작은 창의 글 (design-v2 20.9). 탭의 상태마다 하나 */
import type { ActiveTabStatus } from "../messages.ts";

export type PopupContent = {
  title: string;
  body: string;
  /** "쿠팡 열기" 단추 (쿠팡이 아닌 탭에서만) */
  openCoupang: boolean;
};

export const COUPANG_HOME_URL = "https://www.coupang.com/";

export function popupContentFor(status: ActiveTabStatus): PopupContent {
  switch (status) {
    case "failed":
      return {
        title: "쿠팡 화면에 목록을 붙이지 못했습니다",
        body: "쿠팡 화면이 바뀌었을 수 있습니다. 이번에는 앱의 장보기 탭에서 쿠팡 링크로 장을 봐 주세요. 확장은 쿠팡 화면을 바꾸지 않았습니다.",
        openCoupang: false,
      };
    case "hidden":
      return {
        title: "이 화면에서는 목록을 숨깁니다",
        body: "결제·로그인 화면에는 장보기 목록을 붙이지 않습니다.",
        openCoupang: false,
      };
    case "not-coupang":
      return {
        title: "쿠팡에서 보입니다",
        body: "쿠팡(www.coupang.com)을 열면 오른쪽에 장보기 목록 손잡이가 보입니다.",
        openCoupang: true,
      };
  }
}
