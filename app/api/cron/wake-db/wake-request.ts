/**
 * /api/cron/wake-db 요청 하나를 처리한다 (B-22). route.ts에서 부르고, 테스트는 의존성을 바꿔 끼워 부른다.
 *
 * - 비밀 값이 없거나 틀리면 401. DB 질의를 보내지 않는다 (2번).
 * - 맞으면 DB를 깨우는 질의를 보내고 200. 질의가 실패하면 500. Vercel 로그에서 실패로 보이게 한다.
 * - 로그와 응답에 비밀 값, Authorization 헤더, 접속 정보를 남기지 않는다.
 * - 응답에 Cache-Control: no-store를 붙인다. 중간 캐시가 응답을 들고 있지 않게 한다.
 *   Vercel 문서는 캐시된 응답이 Cron 로그에 보이지 않는다고 적는다.
 */
import { isCronRequestAuthorized } from "./cron-auth.ts";

export type WakeRequestDeps = {
  cronSecret: string | undefined;
  wake: () => Promise<{ tables: string[] }>;
};

const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function handleWakeRequest(
  request: Request,
  deps: WakeRequestDeps,
): Promise<Response> {
  const authorization = request.headers.get("authorization");
  if (!isCronRequestAuthorized(authorization, deps.cronSecret)) {
    console.warn("[DB 깨우기] 비밀 값이 없거나 맞지 않아 거절했습니다");
    return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  }

  try {
    const { tables } = await deps.wake();
    console.info(`[DB 깨우기] 성공: ${tables.join(", ")}`);
    return Response.json({ ok: true, tables }, { headers: NO_STORE });
  } catch (error) {
    console.error("[DB 깨우기] 질의가 실패했습니다", error);
    return Response.json({ ok: false }, { status: 500, headers: NO_STORE });
  }
}
