/**
 * /api/cron/wake-db 요청 하나를 처리한다 (B-22). route.ts에서 부르고, 테스트는 의존성을 바꿔 끼워 부른다.
 *
 * - 비밀 값이 없거나 틀리면 401. DB 질의를 보내지 않는다 (2번).
 * - 맞으면 DB를 깨우는 질의를 보내고 200. 질의가 실패하면 500. Vercel 로그에서 실패로 보이게 한다.
 * - 로그와 응답에 비밀 값, Authorization 헤더, 접속 정보를 남기지 않는다.
 * - 깨우기가 끝나면 계정 정리(B3-15 8번)를 한다: 24시간 지난 신청서 전 계정과 90일 지난 지운 계정 번호를 지우고, 상태별 계정 수를 로그에 남긴다
 *   (낯선 신청 감시). 로그에는 개수만 남긴다. 정리가 실패해도 깨우기 응답(200)은 그대로이고 실패가 로그에 남는다.
 * - 응답에 Cache-Control: no-store를 붙인다. 중간 캐시가 응답을 들고 있지 않게 한다.
 *   Vercel 문서는 캐시된 응답이 Cron 로그에 보이지 않는다고 적는다.
 */
import { isCronRequestAuthorized } from "./cron-auth.ts";

export type WakeRequestDeps = {
  cronSecret: string | undefined;
  wake: () => Promise<{ tables: string[] }>;
  /** 계정 정리 (B3-15 8번). 지운 신청서 전 계정 수와, 정리 뒤 상태별 계정 수. */
  housekeep?: () => Promise<{
    deletedIncomplete: number;
    accounts: Record<string, number>;
    /** 90일이 지나 지운 "지운 계정 번호" 수 (B3-15). */
    purgedDeletedAccountIds?: number;
  }>;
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
    await housekeep(deps);
    return Response.json({ ok: true, tables }, { headers: NO_STORE });
  } catch (error) {
    console.error("[DB 깨우기] 질의가 실패했습니다", error);
    return Response.json({ ok: false }, { status: 500, headers: NO_STORE });
  }
}

async function housekeep(deps: WakeRequestDeps): Promise<void> {
  if (deps.housekeep === undefined) return;
  try {
    const { deletedIncomplete, accounts, purgedDeletedAccountIds } =
      await deps.housekeep();
    const summary = Object.entries(accounts)
      .map(([status, n]) => `${status} ${n}`)
      .join(", ");
    console.info(
      `[계정 정리] 신청서 전 24시간 지난 계정 ${deletedIncomplete}개 지움. 90일 지난 지운 계정 번호 ${purgedDeletedAccountIds ?? 0}개 지움. 지금 계정: ${summary}`,
    );
  } catch (error) {
    console.error("[계정 정리] 실패했습니다", error);
  }
}
