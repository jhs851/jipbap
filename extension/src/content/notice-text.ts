/**
 * 결과 알림의 종류와 글 (design-v2 20.6·20.7). 서비스 워커가 기억한 알림(ResultNotice)을 화면 글로 바꾼다.
 */
import type { ResultNotice } from "../messages.ts";

export type NoticeTone = "ok" | "warn" | "danger";

export function noticeContent(notice: ResultNotice): {
  tone: NoticeTone;
  text: string;
} {
  switch (notice.kind) {
    case "not_coupang":
      return {
        tone: "danger",
        text: "이 품목의 주소가 쿠팡 주소가 아니어서 열지 않았습니다.",
      };
    case "product_saved":
      return {
        tone: "ok",
        text: `${notice.itemName}에 지금 보는 상품을 저장했습니다.`,
      };
    case "product_removed":
      return {
        tone: "ok",
        text: `${notice.itemName}의 저장한 상품을 지웠습니다.`,
      };
    case "fill_done":
      return {
        tone: "ok",
        text: `${notice.itemName}: 수량 ${notice.quantity}개를 채웠습니다. 확인하고 장바구니에 담아 주세요.`,
      };
    case "fill_not_found":
      return {
        tone: "warn",
        text: `${notice.itemName}: 수량 칸을 찾지 못했습니다. 수량 ${notice.quantity}개를 직접 넣어 주세요. 품절이거나 로그인이 필요한 화면일 수 있습니다.`,
      };
    case "fill_mismatch":
      return {
        tone: "warn",
        text: `${notice.itemName}: 수량을 넣었지만 화면에 다르게 보입니다. 수량이 ${notice.quantity}개인지 확인하고 직접 고쳐 주세요.`,
      };
    case "fill_failed":
      return {
        tone: "warn",
        text: `${notice.itemName}: 수량을 채우지 못했습니다. 수량 ${notice.quantity}개를 직접 넣어 주세요.`,
      };
    case "product_not_opened":
      return {
        tone: "warn",
        text: `${notice.itemName}: 저장한 상품 화면이 열리지 않았습니다. 상품이 내려갔을 수 있습니다.`,
      };
    case "paired":
      return { tone: "ok", text: "앱과 연결했습니다." };
  }
}
