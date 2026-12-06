/**
 * 하루 한 번 DB를 깨우는 예약 작업의 주소 (B-22, docs/stack.md T9).
 * vercel.json의 crons가 이 경로를 부른다. Vercel은 운영 배포(Production)에서만 부른다.
 *
 * 캐시: Cache Components가 켜진 앱에서 GET Route Handler는 요청 객체의 헤더를 읽는 순간
 * 빌드 때 미리 만들기(prerender)를 멈추고 요청마다 돈다 (node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md,
 * "With Cache Components"). 이 핸들러는 맨 먼저 Authorization 헤더를 읽으므로 항상 요청 때 돈다.
 * Cache Components에서는 `export const dynamic`을 쓸 수 없다 (route segment config, v16.0.0).
 */
import {
  countAccountsByStatus,
  deleteStaleIncompleteAccounts,
  purgeDeletedAccountIds,
} from "../../../../data/account-housekeeping.ts";
import {
  purgeExpiredConversations,
  purgeExpiredPersonalDataErasures,
} from "../../../../data/conversations.ts";
import { deleteStaleRateLimits } from "../../../../data/rate-limit-housekeeping.ts";
import { wakeDatabase } from "../../../../data/wake-database.ts";
import { handleWakeRequest } from "./wake-request.ts";

export function GET(request: Request): Promise<Response> {
  return handleWakeRequest(request, {
    cronSecret: process.env.CRON_SECRET,
    wake: async () => {
      const woke = await wakeDatabase();
      // 로그인 시도 기록(IP) 정리: 마지막 시도 뒤 24시간 (처리방침 "최대 이틀"). 실패해도 깨우기는 성공이다
      await deleteStaleRateLimits().then(
        (deleted) =>
          console.info(`[시도 기록 정리] 24시간 지난 줄 ${deleted}개 지움`),
        (error: unknown) =>
          console.error("[시도 기록 정리] 실패했습니다", error),
      );
      // 대화 기록 정리 (B3-37, api-v3 8.3): 마지막으로 주고받은 때부터 90일 지난 대화, 90일 지난 "지운 일" 줄.
      // 로그에는 개수만 남긴다(대화 내용·사용자 id 없음). 실패해도 깨우기는 성공이다
      await purgeExpiredConversations().then(
        (deleted) =>
          console.info(`[대화 기록 정리] 90일 지난 대화 ${deleted}개 지움`),
        (error: unknown) =>
          console.error("[대화 기록 정리] 실패했습니다", error),
      );
      await purgeExpiredPersonalDataErasures().then(
        (deleted) =>
          console.info(`[지운 일 기록 정리] 90일 지난 줄 ${deleted}개 지움`),
        (error: unknown) =>
          console.error("[지운 일 기록 정리] 실패했습니다", error),
      );
      return woke;
    },
    housekeep: async () => ({
      deletedIncomplete: await deleteStaleIncompleteAccounts(),
      purgedDeletedAccountIds: await purgeDeletedAccountIds(),
      accounts: await countAccountsByStatus(),
    }),
  });
}
