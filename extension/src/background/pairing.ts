/**
 * 확장 연결 (api-v3 3.2, B3-18, F3-10): 앱에서 받은 연결 코드(8자리, 10분, 한 번만)를 토큰으로 바꿔 둔다.
 * 화면은 design-v3 35.3(연결 칸)·35.5(연결 끊기). 이 함수들은 서비스 워커에서 부른다.
 */
import type { PairReply } from "../messages.ts";
import { type RequestApiDeps, requestApi } from "./request-api.ts";
import { clearToken, saveToken } from "./token-store.ts";

/** 앞뒤 빈칸과 사이 빈칸·붙임표를 떼고 숫자 8자리만 보낸다 */
export function normalizePairingCode(input: string): string {
  return input.replace(/[\s-]/g, "");
}

export async function pairWithCode(
  deps: RequestApiDeps,
  input: string,
): Promise<PairReply> {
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
      : {
          kind: "too-many",
          retryAfterSeconds: result.retryAfterSeconds ?? null,
        };
  }
  if (result.kind === "unreachable") return { kind: "unreachable" };
  return { kind: "failed" };
}

/**
 * 확장 로그아웃 (35.5): 서버에 토큰을 끝내 달라고 보내 보고, **응답과 상관없이** 이 확장의 토큰을 지운다.
 * 서버가 받았으면(성공, 또는 이미 끝나 401) reported, 닿지 못했거나 그 밖이면 unreported.
 */
export async function unpair(
  deps: RequestApiDeps,
): Promise<"reported" | "unreported"> {
  const result = await requestApi("/api/extension/token", deps, {
    method: "DELETE",
  });
  await clearToken();
  return result.kind === "success" || result.kind === "signed-out"
    ? "reported"
    : "unreported";
}
