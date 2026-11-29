/**
 * 앱용 API 요청 하나를 돌리고, 예상 못 한 오류를 500 `{ ok: false, reason: "unexpected" }`로 바꾼다
 * (B2-01, docs/api-v2.md 2.2). v1 서버 액션이 try/catch로 UnexpectedFailure를 돌려주는 것과 같은 자리다.
 *
 * - 규칙에 따른 거절은 data/ 함수가 값으로 돌려주므로 여기까지 오지 않는다. 여기서 잡는 것은 예외뿐이다
 *   (DB 연결 실패, 넘긴 쪽의 실수로 던진 오류 등).
 * - 로그에는 메서드, 경로, 앱이 보낸 X-Jipbap-Client(어느 빌드인지, 2.4)와 오류를 남긴다.
 *   주소의 질의 문자열, 본문, Authorization 머리글은 남기지 않는다.
 * - Next.js가 내부 동작(빌드 때 미리 만들기를 멈추는 신호 등)으로 던지는 오류는 잡지 않고 다시 던진다
 *   (unstable_rethrow, v1 서버 액션과 같다). 잡아 버리면 500 응답이 빌드 결과에 굳을 수 있다.
 */
import { unstable_rethrow } from "next/navigation";
import { unexpectedFailure } from "./api-json.ts";

/** 로그에 남길 X-Jipbap-Client 값의 최대 길이. 밖에서 온 값이라 잘라서 남긴다. */
const CLIENT_LABEL_MAX = 64;

function describeRequest(request: Request): string {
  const { pathname } = new URL(request.url);
  const client =
    request.headers.get("x-jipbap-client")?.slice(0, CLIENT_LABEL_MAX) ??
    "알 수 없음";
  return `${request.method} ${pathname} (client: ${client})`;
}

export async function runApi(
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
