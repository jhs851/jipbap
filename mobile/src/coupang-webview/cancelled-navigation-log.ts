import { type NavigationDecision, parseUrl } from "./navigation-decision";

/**
 * 판정 표가 취소한 이동의 기록 (F3-46 4번, QA3-05 BUG-RA-2). 실제 로그인·담기에 필요한 쿠팡 밖 주소(보안 문자 등)를 찾는 재료다.
 *
 * 주소 원문은 남기지 않는다 — 질문·경로·`#` 뒤·사용자 정보·포트에는 검색어, 로그인 뒤 돌아갈 주소, 토큰이 실릴 수 있다.
 * 남기는 것은 판정 표가 보는 것만이다: 취소한 까닭(판정 표의 reason), 스킴, http(s)면 호스트(`parseUrl`과 같은 읽기),
 * applink면 대신 쿠팡 화면을 열었는지. 기기 밖으로 보내지 않는다 — 기기의 시스템 기록(Xcode·Console.app)에만 남는다.
 */
export type CancelledNavigationNote = {
  web: "cart" | "save";
  reason: Extract<NavigationDecision, { kind: "cancel" }>["reason"];
  /** 읽지 못한 주소면 null */
  scheme: string | null;
  /** http(s)가 아니거나 읽지 못하면 null */
  host: string | null;
  /** applink의 fallbackUrl(쿠팡 화면)을 대신 열었나 */
  opened: boolean;
};

export function cancelledNavigationNoteOf(
  web: "cart" | "save",
  url: string,
  decision: Extract<NavigationDecision, { kind: "cancel" }>,
): CancelledNavigationNote {
  const parsed = parseUrl(url);
  return {
    web,
    reason: decision.reason,
    scheme: parsed?.scheme ?? null,
    host: parsed?.host ?? null,
    opened: decision.open !== undefined,
  };
}

export function logCancelledNavigation(
  web: "cart" | "save",
  url: string,
  decision: NavigationDecision,
): void {
  if (decision.kind !== "cancel") return;
  console.info(
    "[coupang-webview] 이동 취소",
    JSON.stringify(cancelledNavigationNoteOf(web, url, decision)),
  );
}
