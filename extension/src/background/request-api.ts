/**
 * 서비스 워커가 앱용 JSON API를 부르는 얇은 함수 (docs/api-v2.md 2.2·2.4). 앱의 mobile/src/api/request-api.ts와 같은 규칙이다.
 *
 * 응답은 HTTP 상태가 아니라 본문으로 나눈다:
 * - 본문이 JSON이고 `ok === true` → 성공
 * - 본문이 JSON이고 `ok === false`이며 `reason`이 그 API의 거절 사유 목록 안 → 거절
 * - 그 밖의 모든 경우(500, 405·429의 빈 본문이나 HTML, 네트워크 실패, JSON이 아님, 모르는 reason) → 예상 못 한 오류
 */

type Rejection = { ok: false; reason: string };

export type ApiResult<TSuccess, TRejection extends Rejection = Rejection> =
  | { kind: "success"; body: TSuccess }
  | { kind: "rejected"; body: TRejection }
  | { kind: "unexpected" };

export type RequestApiDeps = {
  /** 서버 주소 (wxt.config.ts의 빌드 모드별 값). */
  baseUrl: string;
  /** manifest의 version. 머리글 `X-Jipbap-Client: chrome-extension/<버전>`에 쓴다 (docs/api-v2.md 2.4). */
  extensionVersion: string;
  fetch: typeof fetch;
};

type RequestOptions<TRejection extends Rejection> = {
  method?: "GET" | "PUT" | "DELETE";
  /** PUT의 본문 (2.4: 쓰기는 언제나 JSON 객체 하나) */
  body?: Record<string, unknown>;
  /** 이 API의 거절 사유. 목록 밖의 reason은 예상 못 한 오류다 */
  rejectionReasons?: readonly TRejection["reason"][];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function requestApi<
  TSuccess extends { ok: true },
  TRejection extends Rejection = Rejection,
>(
  path: string,
  deps: RequestApiDeps,
  options: RequestOptions<TRejection> = {},
): Promise<ApiResult<TSuccess, TRejection>> {
  const { method = "GET", body, rejectionReasons = [] } = options;
  const headers: Record<string, string> = {
    "X-Jipbap-Client": `chrome-extension/${deps.extensionVersion}`,
  };
  if (method === "PUT") headers["Content-Type"] = "application/json";

  let parsed: unknown;
  try {
    const response = await deps.fetch(`${deps.baseUrl}${path}`, {
      method,
      headers,
      body: method === "PUT" ? JSON.stringify(body ?? {}) : undefined,
      // 서버도 Cache-Control: no-store를 붙인다 (docs/api-v2.md 6장). 확장 쪽에서도 캐시를 쓰지 않는다.
      cache: "no-store",
    });
    parsed = await response.json();
  } catch {
    return { kind: "unexpected" };
  }
  if (!isRecord(parsed)) return { kind: "unexpected" };
  if (parsed.ok === true) return { kind: "success", body: parsed as TSuccess };
  if (
    parsed.ok === false &&
    typeof parsed.reason === "string" &&
    (rejectionReasons as readonly string[]).includes(parsed.reason)
  ) {
    return { kind: "rejected", body: parsed as TRejection };
  }
  return { kind: "unexpected" };
}
