/**
 * 서비스 워커가 앱용 JSON API를 부르는 얇은 함수 (docs/api-v2.md 2.2·2.4). 앱의 mobile/src/api/request-api.ts와 같은 규칙이다.
 *
 * 응답은 HTTP 상태가 아니라 본문으로 나눈다:
 * - 본문이 JSON이고 `ok === true` → 성공
 * - 본문이 JSON이고 `ok === false`이며 `reason`이 그 API의 거절 사유 목록 안 → 거절
 * - 그 밖의 모든 경우(500, 405·429의 빈 본문이나 HTML, 네트워크 실패, JSON이 아님, 모르는 reason) → 예상 못 한 오류
 *
 * v3 확장 로그인 (api-v3 1장, B3-18, F3-10): 토큰이 있으면 `Authorization: Bearer <토큰>`을 싣는다.
 * 서버가 401 `unauthenticated` 또는 403 `auto_cart_disabled`를 주면(기간 지남·앱 로그아웃·비밀번호 재설정·자동 담기 꺼짐)
 * 연결이 끝난 것이다: `auth.signedOut`을 부르고 로그인 안 됨으로 알린다 (design-v3 35.4).
 * 서버에 닿지 못함(fetch가 던짐)은 `unreachable`로 따로 둔다: 연결 칸·연결 끊기의 문구가 다르다 (35.3·35.5).
 */

type Rejection = { ok: false; reason: string };

export type ApiResult<TSuccess, TRejection extends Rejection = Rejection> =
  | { kind: "success"; body: TSuccess }
  | {
      kind: "rejected";
      body: TRejection;
      /** `Retry-After` 머리글(초). 머리글이 없으면 칸이 없다 (429 too_many_attempts, api-v3 3.2) */
      retryAfterSeconds?: number;
    }
  | { kind: "unexpected" }
  /** 서버에 닿지 못함 (네트워크 실패). 부르는 쪽이 문구를 가르지 않으면 unexpected와 같이 다룬다 */
  | { kind: "unreachable" }
  /** 401 unauthenticated: 토큰을 지웠다. 확장은 로그인 안 됨으로 돌아간다 */
  | { kind: "signed-out" };

export type RequestApiDeps = {
  /** 서버 주소 (wxt.config.ts의 빌드 모드별 값). */
  baseUrl: string;
  /** manifest의 version. 머리글 `X-Jipbap-Client: chrome-extension/<버전>`에 쓴다 (docs/api-v2.md 2.4). */
  extensionVersion: string;
  fetch: typeof fetch;
  /** 확장 토큰 (token-store.ts). 없으면(테스트·옛 호출) 머리글 없이 보낸다 */
  auth?: {
    readToken: () => Promise<string | null>;
    /** 연결이 끝났을 때(401 unauthenticated, 403 auto_cart_disabled): 토큰과 기억한 값을 지운다 */
    signedOut: () => Promise<void>;
  };
};

type RequestOptions<TRejection extends Rejection> = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  /** POST·PUT의 본문 (2.4: 쓰기는 언제나 JSON 객체 하나) */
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
  const writes = method === "PUT" || method === "POST";
  if (writes) headers["Content-Type"] = "application/json";
  const token = (await deps.auth?.readToken()) ?? null;
  if (token !== null) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await deps.fetch(`${deps.baseUrl}${path}`, {
      method,
      headers,
      body: writes ? JSON.stringify(body ?? {}) : undefined,
      // 서버도 Cache-Control: no-store를 붙인다 (docs/api-v2.md 6장). 확장 쪽에서도 캐시를 쓰지 않는다.
      cache: "no-store",
    });
  } catch {
    return { kind: "unreachable" };
  }
  const { status } = response;
  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    return { kind: "unexpected" };
  }
  if (!isRecord(parsed)) return { kind: "unexpected" };
  const ended =
    (status === 401 && parsed.reason === "unauthenticated") ||
    (status === 403 && parsed.reason === "auto_cart_disabled");
  if (ended) {
    await deps.auth?.signedOut();
    return { kind: "signed-out" };
  }
  if (parsed.ok === true) return { kind: "success", body: parsed as TSuccess };
  if (
    parsed.ok === false &&
    typeof parsed.reason === "string" &&
    (rejectionReasons as readonly string[]).includes(parsed.reason)
  ) {
    const retryAfter = Number(response.headers.get("Retry-After"));
    return response.headers.has("Retry-After") &&
      Number.isFinite(retryAfter) &&
      retryAfter >= 0
      ? {
          kind: "rejected",
          body: parsed as TRejection,
          retryAfterSeconds: retryAfter,
        }
      : { kind: "rejected", body: parsed as TRejection };
  }
  return { kind: "unexpected" };
}
