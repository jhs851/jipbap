/**
 * `POST /api/extension/pairing-code` (api-v3 3.2, B3-18): 승인됨 + 자동 담기가 켜진 계정만. 10분, 한 번만, 새로 받으면 앞 코드는 끝난다.
 * 응답 타입 `PairingCodeResponse`는 v3/after-b의 domain/api-responses.ts에 있다. merge 뒤 그 타입으로 바꾼다.
 */
import { requestApi } from "../api/request-api";

/** v3/after-b의 PairingCodeSuccess와 같은 모양 */
type PairingCodeSuccess = { ok: true; code: string; expiresAt: string };

export type PairingCodeOutcome =
  | { kind: "issued"; code: string; expiresAt: string }
  /** 403 auto_cart_disabled: 그사이 자동 담기가 꺼짐 */
  | { kind: "auto-cart-disabled" }
  /** 서버에 닿지 못함 */
  | { kind: "offline" }
  /** 그 밖 (5xx, 20초) */
  | { kind: "failed" };

export async function requestPairingCode(): Promise<PairingCodeOutcome> {
  const result = await requestApi<
    PairingCodeSuccess,
    { ok: false; reason: "auto_cart_disabled" }
  >("/api/extension/pairing-code", {
    method: "POST",
    rejectionReasons: ["auto_cart_disabled"],
  });
  if (result.kind === "success") {
    const { code, expiresAt } = result.body;
    return { kind: "issued", code, expiresAt };
  }
  if (result.kind === "rejected") return { kind: "auto-cart-disabled" };
  return result.network === true ? { kind: "offline" } : { kind: "failed" };
}
