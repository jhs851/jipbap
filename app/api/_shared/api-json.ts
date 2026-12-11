/**
 * 앱용 API의 응답을 만든다 (B2-01, docs/api-v2.md 2.2·2.3·6장).
 *
 * - 모든 응답은 JSON이고 본문에 ok가 있다. Response.json이 Content-Type: application/json을 붙인다.
 * - 모든 응답에 Cache-Control: no-store를 붙인다. 폰의 네트워크 층이나 중간 장치가 응답을 재사용하지 않게 한다.
 * - CORS 허용 머리글(Access-Control-Allow-Origin)은 붙이지 않는다 (8.3). 다른 웹사이트의 스크립트가
 *   심바의 브라우저로 응답을 읽지 못하게 한다. 앱과 확장은 CORS 검사를 받지 않는다.
 * - data/ 함수의 규칙 거절은 200 그대로(apiJson), API 층의 거절은 4xx(rejectAtApiLayer), 예상 못 한 오류는 500.
 */
import type {
  ApiLayerRejection,
  ApiLayerRejectionReason,
} from "../../../domain/api-responses.ts";
import type { UnexpectedFailure } from "../../../domain/write-result.ts";

const HEADERS = { "Cache-Control": "no-store" } as const;

/** API 층 거절 사유마다의 HTTP 상태 (docs/api-v2.md 2.3). */
const REJECTION_STATUS: Record<ApiLayerRejectionReason, number> = {
  invalid_input: 400,
  unsupported_media_type: 415,
  payload_too_large: 413,
  unknown_endpoint: 404,
  too_many_attempts: 429,
  unauthenticated: 401,
  application_incomplete: 403,
  pending_approval: 403,
  not_admin: 403,
  ai_disabled: 403,
  ai_consent_required: 403,
  ai_reconsent_required: 403,
  password_change_required: 403,
  no_password_login: 400,
  auto_cart_disabled: 403,
  body_consent_required: 403,
};

/** 본문 하나를 JSON 응답으로 만든다. 성공과 data/의 규칙 거절은 200이다. */
export function apiJson<Body extends { ok: boolean }>(
  body: Body,
  status = 200,
): Response {
  return Response.json(body, { status, headers: HEADERS });
}

/** data/ 함수를 부르기 전에 API 층에서 거절한다. */
export function rejectAtApiLayer(reason: ApiLayerRejectionReason): Response {
  const body: ApiLayerRejection = { ok: false, reason };
  return apiJson(body, REJECTION_STATUS[reason]);
}

/** 예상 못 한 오류의 응답 (500). 오류 내용은 본문에 싣지 않는다. */
export function unexpectedFailure(): Response {
  const body: UnexpectedFailure = { ok: false, reason: "unexpected" };
  return apiJson(body, 500);
}
