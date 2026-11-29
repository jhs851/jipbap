/**
 * API 문서(docs/api-v2.md)에 없는 `/api/...` 주소 (B2-01 3번, 2.3 unknown_endpoint).
 *
 * 이 파일이 없으면 Next.js가 웹의 404 화면(HTML)을 돌려준다. 앱은 그것도 예상 못 한 오류로 다루지만,
 * 주소를 잘못 적은 실수가 로그와 응답에서 바로 보이도록 JSON 404를 돌려준다.
 * 정해진 주소(`/api/today`, `/api/cron/wake-db` 등)가 이 모든 주소 잡기보다 먼저 맞는다 (Next 동적 경로 규칙).
 * 레시피가 없을 때의 not_found(200)와 섞이지 않게 이름을 달리 둔다.
 */
import { rejectAtApiLayer } from "../_shared/api-json.ts";

function unknownEndpoint(): Response {
  return rejectAtApiLayer("unknown_endpoint");
}

export const GET = unknownEndpoint;
export const POST = unknownEndpoint;
export const PUT = unknownEndpoint;
export const PATCH = unknownEndpoint;
export const DELETE = unknownEndpoint;
