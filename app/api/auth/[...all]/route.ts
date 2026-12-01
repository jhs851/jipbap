/**
 * 로그인 라이브러리의 주소 묶음 `/api/auth/*` (B3-01, docs/api-v3.md 3.1).
 * 이메일 가입·로그인, 세션 보기, 로그아웃, 비밀번호 바꾸기 등은 Better Auth가 처리한다 (data/auth.ts).
 * 세션 없이 부를 수 있는 주소 목록에 든다 (설계 5장). 요청 한도는 라이브러리가 건다 (B3-16).
 */
import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "../../../../data/auth.ts";

function handle(request: Request): Promise<Response> {
  return getAuth().handler(request);
}

export const { GET, POST } = toNextJsHandler(handle);
