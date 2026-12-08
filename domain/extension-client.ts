/**
 * 확장 토큰이 어느 확장 것인가 (묶음 라 B3-49, docs/api-v3.md 10.2). 순수 값만 둔다. 서버·앱·확장이 같이 쓴다.
 *
 * - pc: PC Chrome 쿠팡 확장. 사용자가 앱에서 받은 연결 코드를 넣어 연결한다(B3-18).
 * - safari: 아이폰 앱에 든 Safari 웹 확장. 앱이 로그인 세션으로 연결 코드를 받아 곧바로 토큰으로 바꿔
 *   공유 키체인에 둔다(decisions 380행 Q1 A, docs/stack-v2.md E.14.2). 사용자가 코드를 넣지 않는다.
 */

export const EXTENSION_CLIENTS = ["pc", "safari"] as const;

export type ExtensionClient = (typeof EXTENSION_CLIENTS)[number];

/**
 * 요청 본문의 `client` 값. 없으면(undefined) pc다 — 옛 앱(빌드 7)과 옛 PC 확장은 이 칸을 보내지 않는다(10.5).
 * 그 밖의 값(null, 다른 글자, 숫자)은 null이고 부르는 쪽이 400 invalid_input으로 거절한다.
 */
export function extensionClientOf(value: unknown): ExtensionClient | null {
  if (value === undefined) return "pc";
  return EXTENSION_CLIENTS.find((client) => client === value) ?? null;
}
