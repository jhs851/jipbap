/**
 * 앱용 JSON API를 부르는 얇은 함수 (docs/api-v2.md 2.2·2.4, docs/stack-v2.md F.3 "응답 처리").
 *
 * 응답은 HTTP 상태가 아니라 본문으로 나눈다:
 * - 본문이 JSON이고 `ok === true` → 성공
 * - 본문이 JSON이고 `ok === false`이며 `reason`이 그 API의 거절 사유 목록 안 → 거절
 * - 그 밖의 모든 경우(500, 405·429의 빈 본문이나 HTML, 네트워크 실패, JSON이 아님, 모르는 reason) → 예상 못 한 오류
 *
 * v3 계정 (docs/api-v3.md 1장): 기기에 둔 세션 쿠키를 `Cookie` 머리글로 싣는다. 서버가 401 `unauthenticated`를 돌려주면
 * (세션 끝남·삭제·재설정) 로그인 모듈에 알려 로그인 화면으로 바꾸고, 이 요청은 예상 못 한 오류로 끝낸다 (design-v3 31.7).
 */
import { nativeBuildVersion } from "expo-application";
import { timeout } from "../theme/tokens";
import { notifyUnauthenticated, sessionCookie } from "./session-link";

type Rejection = { ok: false; reason: string };

export type ApiResult<TSuccess, TRejection extends Rejection> =
  | { kind: "success"; body: TSuccess }
  | { kind: "rejected"; body: TRejection }
  /** network: 서버에 닿지 못함(응답 자체가 없음, 시간 초과·멈춤 제외). 로그인 묶음이 "인터넷 연결" 문구를 가른다 (design-v3 31.3) */
  | { kind: "unexpected"; network?: boolean };

type RequestApiOptions<TRejection extends Rejection> = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  /** POST·PUT의 본문. 비우면 `{}`를 보낸다 (docs/api-v2.md 2.4: 본문이 필요 없는 동작도 `{}`). */
  body?: Record<string, unknown>;
  /** 이 API의 거절 사유 목록. 목록 밖의 reason은 예상 못 한 오류다. */
  rejectionReasons?: readonly TRejection["reason"][];
  /** AI를 부르는 API에만: `Authorization: Bearer <잠금 풀기 값>` (docs/api-v2.md 2.4, 9장) */
  bearer?: string;
  /**
   * 이 시간(ms)이 지나도 답이 없으면 예상 못 한 오류로 본다 (docs/design-v2.md 1.17 시간 제한).
   * 주지 않으면 읽기(GET) timeout.read 15초, 쓰기 timeout.write 20초
   */
  timeoutMs?: number;
  /** 같은 쓰기를 한 번만 하게 하는 키 (`Idempotency-Key` 머리글, api-v2 5.3 레시피 추가) */
  idempotencyKey?: string;
  /** 부르는 쪽이 기다리기를 멈출 때 (대화의 그만두기, 16.3). 멈추면 예상 못 한 오류로 끝난다 */
  signal?: AbortSignal;
};

/**
 * 서버 주소. 빌드 종류마다 다르다 (F2-01 5번, mobile/README.md):
 * 개발용 빌드는 Metro가 읽는 mobile/.env.local, 운영·시뮬레이터 빌드는 eas.json의 env.
 * `process.env.EXPO_PUBLIC_…`을 이 모양 그대로 써야 번들러가 값을 넣는다.
 */
function apiBaseUrl(): string | undefined {
  return process.env.EXPO_PUBLIC_API_BASE_URL;
}

/** 서버 로그에서 어느 빌드가 부른 요청인지 알기 위한 머리글 (docs/api-v2.md 2.4). */
function clientHeader(): string {
  return `ios/${nativeBuildVersion ?? "unknown"}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function requestApi<
  TSuccess extends { ok: true },
  TRejection extends Rejection = Rejection,
>(
  path: string,
  options: RequestApiOptions<TRejection> = {},
): Promise<ApiResult<TSuccess, TRejection>> {
  const {
    method = "GET",
    body,
    rejectionReasons = [],
    bearer,
    timeoutMs = method === "GET" ? timeout.read : timeout.write,
    signal,
    idempotencyKey,
  } = options;
  const baseUrl = apiBaseUrl();
  if (baseUrl === undefined || baseUrl === "") return { kind: "unexpected" };

  const writes = method === "POST" || method === "PUT";
  const headers: Record<string, string> = { "X-Jipbap-Client": clientHeader() };
  if (writes) headers["Content-Type"] = "application/json";
  if (bearer !== undefined) headers.Authorization = `Bearer ${bearer}`;
  if (idempotencyKey !== undefined) headers["Idempotency-Key"] = idempotencyKey;

  // 시간 제한은 기기의 세션 쿠키를 읽는 것부터 센다 (부른 순간부터 15·20초)
  const abort = new AbortController();
  const timer =
    timeoutMs === undefined
      ? undefined
      : setTimeout(() => abort.abort(), timeoutMs);
  const stop = () => abort.abort();
  signal?.addEventListener("abort", stop);
  let parsed: unknown;
  let status = 0;
  try {
    const cookie = await sessionCookie();
    if (cookie !== "") headers.Cookie = cookie;
    // 쿠키를 읽는 사이 시간이 다 됐거나 부른 쪽이 멈췄으면 보내지 않는다
    if (signal?.aborted || abort.signal.aborted) return { kind: "unexpected" };
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: writes ? JSON.stringify(body ?? {}) : undefined,
      signal: abort.signal,
      // 쿠키는 위에서 직접 싣는다. iOS가 따로 기억해 둔 쿠키를 섞지 않는다
      credentials: "omit",
    });
    status = response.status;
    parsed = await response.json();
  } catch {
    // 서버에 닿지 못함, 시간 초과, 멈춤, 본문이 JSON이 아님(빈 본문, HTML 오류 페이지)
    return status === 0 && !abort.signal.aborted
      ? { kind: "unexpected", network: true }
      : { kind: "unexpected" };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
  if (abort.signal.aborted) return { kind: "unexpected" };

  if (!isRecord(parsed)) return { kind: "unexpected" };
  if (status === 401 && parsed.reason === "unauthenticated") {
    notifyUnauthenticated();
    return { kind: "unexpected" };
  }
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
