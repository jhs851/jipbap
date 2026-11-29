/**
 * 그림자 DOM의 열림·닫힘 (docs/stack-v2.md 쿠팡 확장 절 E.3).
 * 운영·개발 빌드는 닫힘: 쿠팡 스크립트가 `element.shadowRoot`로 목록 안을 들여다보지 못하게 한다.
 * E2E 빌드만 열림: Playwright 찾기(locator)는 열린 그림자 DOM만 들어갈 수 있다. 다른 것은 같다.
 */
export function shadowModeFor(mode: string): "open" | "closed" {
  return mode === "e2e" ? "open" : "closed";
}
