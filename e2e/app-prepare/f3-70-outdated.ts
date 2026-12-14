/**
 * 캡처 captures/f3-70-states(outdated)의 시작 상태. 오늘 2026-12-06 고정 서버.
 * - E2E 계정 AI 켜짐·AI 동의함 (리셋 그대로)
 * - 말로 시키기 기록 동의를 받는 목록 밖의 옛 버전으로 켜 둠 → `/api/me` assistantLogConsent: outdated (design-v3 33.9 "켜짐 + outdated")
 */
import { connectE2e } from "../../db/e2e/connect.ts";
import { assertE2eMarker } from "../../db/e2e/marker.ts";
import { resetE2eDatabase } from "../../db/e2e/prepare.ts";
import { consentRecords } from "../../db/schema.ts";

const { userId } = await resetE2eDatabase();
const { db, close } = connectE2e();
try {
  await assertE2eMarker(db);
  await db
    .insert(consentRecords)
    .values({ userId, kind: "assistant_log", version: "2026-01-01" });
} finally {
  await close();
}
console.log(
  "[성공] F3-70 outdated 시작 상태: AI 켜짐·동의함, 기록 동의 옛 버전",
);
