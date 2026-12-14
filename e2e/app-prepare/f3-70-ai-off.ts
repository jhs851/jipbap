/**
 * 캡처 captures/f3-70-states(AI 꺼짐)의 시작 상태. 오늘 2026-12-06 고정 서버.
 * - E2E 계정 AI 꺼짐 (관리자가 끈 상태, 설정 기록 묶음은 v2 14.5 "AI 꺼짐" 모양)
 */
import { eq } from "drizzle-orm";
import { connectE2e } from "../../db/e2e/connect.ts";
import { assertE2eMarker } from "../../db/e2e/marker.ts";
import { resetE2eDatabase } from "../../db/e2e/prepare.ts";
import { authUsers } from "../../db/schema.ts";

const { userId } = await resetE2eDatabase();
const { db, close } = connectE2e();
try {
  await assertE2eMarker(db);
  await db
    .update(authUsers)
    .set({ aiEnabled: false })
    .where(eq(authUsers.id, userId));
} finally {
  await close();
}
console.log("[성공] F3-70 AI 꺼짐 시작 상태");
