/**
 * 앱용 API 요청 하나를 돌리고, 예상 못 한 오류를 500 `{ ok: false, reason: "unexpected" }`로 바꾼다
 * (B2-01, docs/api-v2.md 2.2). v1 서버 액션이 try/catch로 UnexpectedFailure를 돌려주는 것과 같은 자리다.
 *
 * - 규칙에 따른 거절은 data/ 함수가 값으로 돌려주므로 여기까지 오지 않는다. 여기서 잡는 것은 예외뿐이다
 *   (DB 연결 실패, 넘긴 쪽의 실수로 던진 오류 등).
 * - 로그에는 메서드, 경로, 앱이 보낸 X-Jipbap-Client(어느 빌드인지, 2.4)와 오류를 남긴다.
 *   주소의 질의 문자열, 본문, Authorization 머리글은 남기지 않는다.
 * - 로그인 검사 (v3 B3-02, docs/v3-auth-design.md 1.7·5장): runApi는 일(work)을 하기 전에 입구 검사(data/access.ts)를 한다.
 *   세션이 없으면 401 unauthenticated이고 work를 부르지 않는다(사용자 데이터에 닿지 않는다).
 *   work는 그 요청의 주인(UserId)을 받아 data/ 함수의 첫 인자로 넘긴다 (B3-09). 신청서 전·승인 대기는 403(B3-03 3번)이다.
 *   세션 없이 열리는 주소(설계 5장의 오늘·보여줄 주)만 runPublicApi를, 내 상태·신청서는 runSessionApi를 쓴다.
 *   새 주소가 어느 쪽을 쓰는지는 app/api/session-required.b3-02.test.ts가 route.ts를 모두 찾아 확인한다.
 * - Next.js가 내부 동작(빌드 때 미리 만들기를 멈추는 신호 등)으로 던지는 오류는 잡지 않고 다시 던진다
 *   (unstable_rethrow, v1 서버 액션과 같다). 잡아 버리면 500 응답이 빌드 결과에 굳을 수 있다.
 */
import { unstable_rethrow } from "next/navigation";
import {
  resolveAdminAccess,
  resolveApiAccess,
  resolveExtensionAccess,
  resolveSessionUser,
  type SessionUser,
} from "../../../data/access.ts";
import type { UserId } from "../../../domain/account.ts";
import type { ExtensionClient } from "../../../domain/extension-client.ts";
import { rejectAtApiLayer, unexpectedFailure } from "./api-json.ts";

/** 로그에 남길 X-Jipbap-Client 값의 최대 길이. 밖에서 온 값이라 잘라서 남긴다. */
const CLIENT_LABEL_MAX = 64;

function describeRequest(request: Request): string {
  const { pathname } = new URL(request.url);
  const client =
    request.headers.get("x-jipbap-client")?.slice(0, CLIENT_LABEL_MAX) ??
    "알 수 없음";
  return `${request.method} ${pathname} (client: ${client})`;
}

/** 로그인을 요구하는 앱용 API. 입구 검사를 통과하면 그 요청의 주인을 work에 넘긴다. */
export function runApi(
  request: Request,
  work: (userId: UserId) => Promise<Response>,
): Promise<Response> {
  return runPublicApi(request, async () => {
    const result = await resolveApiAccess(request.headers);
    if (!result.ok) return rejectAtApiLayer(result.reason);
    return work(result.userId);
  });
}

/**
 * 쿠팡 확장도 쓰는 앱용 API (장보기 목록, 재료별 쿠팡 상품, B3-18). 세션 쿠키 또는 확장 토큰(`Authorization: Bearer`)을 받는다.
 * work는 부른 쪽(caller: 앱이면 "app", 확장 토큰이면 "pc"·"safari", B3-49)도 받는다.
 * 그 밖의 주소는 runApi(세션 쿠키만)다.
 */
export function runExtensionApi(
  request: Request,
  work: (userId: UserId, caller: "app" | ExtensionClient) => Promise<Response>,
): Promise<Response> {
  return runPublicApi(request, async () => {
    const result = await resolveExtensionAccess(request.headers);
    if (!result.ok) return rejectAtApiLayer(result.reason);
    return work(result.userId, result.caller);
  });
}

/** 관리자 주소 (승인 화면, B3-12). 승인된 사용자 검사 뒤 관리자가 아니면 403 not_admin이고 work를 부르지 않는다. */
export function runAdminApi(
  request: Request,
  work: (adminId: UserId) => Promise<Response>,
): Promise<Response> {
  return runPublicApi(request, async () => {
    const result = await resolveAdminAccess(request.headers);
    if (!result.ok) return rejectAtApiLayer(result.reason);
    return work(result.userId);
  });
}

/**
 * 세션만 보는 앱용 API (내 상태, 신청서, B3-03). 신청서 전·대기인 사람도 부른다.
 * 세션이 없으면 401이다.
 */
export function runSessionApi(
  request: Request,
  work: (user: SessionUser) => Promise<Response>,
): Promise<Response> {
  return runPublicApi(request, async () => {
    const result = await resolveSessionUser(request.headers);
    if (!result.ok) return rejectAtApiLayer(result.reason);
    return work(result.user);
  });
}

/** 세션 없이 열리는 앱용 API (설계 5장 목록). 예상 못 한 오류만 500으로 바꾼다. */
export async function runPublicApi(
  request: Request,
  work: () => Promise<Response>,
): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    unstable_rethrow(error);
    console.error(
      `[앱 API] ${describeRequest(request)} 예상 못 한 오류`,
      error,
    );
    return unexpectedFailure();
  }
}
