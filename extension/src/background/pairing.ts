/**
 * 확장 연결 (api-v3 3.2, B3-18, F3-10): 앱에서 받은 연결 코드(8자리, 10분, 한 번만)를 토큰으로 바꿔 둔다.
 * 화면(팝업의 코드 입력)은 design-v3 35장을 기다린다. 이 함수들은 서비스 워커에서 부른다.
 */
import { type RequestApiDeps, requestApi } from "./request-api.ts";
import { clearToken, saveToken } from "./token-store.ts";

export type PairResult =
  | { kind: "paired" }
  /** 400 pairing_code_invalid: 없음·끝남·이미 씀·주인이 승인 아님·자동 담기 꺼짐 */
  | { kind: "invalid-code" }
  /** 429 too_many_attempts (같은 IP 10분에 10번) */
  | { kind: "too-many" }
  | { kind: "failed" };

/** 앞뒤 빈칸과 사이 빈칸·붙임표를 떼고 숫자 8자리만 보낸다 */
export function normalizePairingCode(input: string): string {
  return input.replace(/[\s-]/g, "");
}

export async function pairWithCode(
  deps: RequestApiDeps,
  input: string,
): Promise<PairResult> {
  const result = await requestApi<
    { ok: true; token: string; expiresAt: string },
    { ok: false; reason: "pairing_code_invalid" | "too_many_attempts" }
  >("/api/extension/token", deps, {
    method: "POST",
    body: { code: normalizePairingCode(input) },
    rejectionReasons: ["pairing_code_invalid", "too_many_attempts"],
  });
  if (result.kind === "success") {
    await saveToken({
      token: result.body.token,
      expiresAt: result.body.expiresAt,
    });
    return { kind: "paired" };
  }
  if (result.kind === "rejected") {
    return result.body.reason === "pairing_code_invalid"
      ? { kind: "invalid-code" }
      : { kind: "too-many" };
  }
  return { kind: "failed" };
}

/** 확장 로그아웃: 서버에 토큰을 끝내 달라고 보내 보고(실패해도), 이 확장의 토큰을 지운다 */
export async function unpair(deps: RequestApiDeps): Promise<void> {
  await requestApi("/api/extension/token", deps, { method: "DELETE" });
  await clearToken();
}
