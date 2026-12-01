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
} from "../../../../data/account-housekeeping.ts";
import { reportMonthlyAiCost } from "../../../../data/ai-usage.ts";
import { wakeDatabase } from "../../../../data/wake-database.ts";
import { handleWakeRequest } from "./wake-request.ts";

export function GET(request: Request): Promise<Response> {
  return handleWakeRequest(request, {
    cronSecret: process.env.CRON_SECRET,
    wake: () => wakeDatabase(),
    housekeep: async () => {
      // 이번 달 전체 AI 대략 금액 한 줄과, 경보 값을 넘었으면 경보 (B3-14 6번, README)
      await reportMonthlyAiCost();
      return {
        deletedIncomplete: await deleteStaleIncompleteAccounts(),
        accounts: await countAccountsByStatus(),
      };
    },
  });
}
