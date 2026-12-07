/**
 * 쓰기 요청(POST, PUT)의 본문을 읽는다 (B2-01, docs/api-v2.md 2.3·2.4·8.3).
 *
 * 받는 것은 `Content-Type: application/json`이고 16 KB 이하인 JSON 객체 하나다.
 * - Content-Type이 JSON이 아니면 unsupported_media_type(415). 다른 웹사이트의 폼 전송이나 text/plain 요청은
 *   브라우저가 사전 확인 없이 보낼 수 있다. JSON을 요구하면 브라우저가 먼저 허락을 묻고, CORS 허용이 없으므로
 *   본 요청이 나가지 않는다. 그래서 본문이 없는 동작(새로 짜기, 확정)도 `{}`를 보낸다.
 * - 16 KB를 넘으면 payload_too_large(413). 레시피 하나가 가장 큰 본문이고 1 KB 안쪽이다.
 *   건강 앱 받기(`POST /api/weight-records/health`, B3-46)만 maxBytes로 64 KB를 넘긴다 (api-v3 8.5).
 * - JSON으로 읽히지 않거나 객체가 아니면(배열, null, 숫자, 빈 본문) invalid_input(400).
 * - 본문 안의 항목 검사는 하지 않는다. data/ 함수가 지금처럼 한다 (docs/stack-v2.md be-3).
 *
 * 거절은 사유 코드로 돌려준다. 응답은 부르는 쪽이 rejectAtApiLayer로 만든다.
 */
import type { ApiLayerRejectionReason } from "../../../domain/api-responses.ts";

/** 받는 본문의 최대 크기 (바이트). */
export const MAX_BODY_BYTES = 16 * 1024;

export type JsonBodyResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; reason: ApiLayerRejectionReason };

/** `application/json`, `application/json; charset=utf-8`은 받는다. 대소문자는 가리지 않는다. */
function isJsonContentType(contentType: string | null): boolean {
  if (contentType === null) return false;
  const mediaType = contentType.split(";")[0]?.trim().toLowerCase();
  return mediaType === "application/json";
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function readJsonObjectBody(
  request: Request,
  maxBytes: number = MAX_BODY_BYTES,
): Promise<JsonBodyResult> {
  if (!isJsonContentType(request.headers.get("content-type"))) {
    return { ok: false, reason: "unsupported_media_type" };
  }

  // 길이를 미리 밝힌 요청은 읽기 전에 끊는다. 밝히지 않은 요청은 읽은 뒤 잰다.
  // (Vercel 함수가 받는 본문은 어차피 4.5 MB까지다.)
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return { ok: false, reason: "payload_too_large" };
  }
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > maxBytes) {
    return { ok: false, reason: "payload_too_large" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    );
  } catch {
    return { ok: false, reason: "invalid_input" };
  }
  if (!isPlainObject(parsed)) return { ok: false, reason: "invalid_input" };
  return { ok: true, body: parsed };
}
