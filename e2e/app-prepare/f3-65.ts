/**
 * 앱 Maestro 흐름 F3-65·F3-67(mobile/.maestro/f3-65.yaml)의 시작 상태. 가짜 AI 대본 e2e/ai-scripts/f3-65.json(단위마다 다른 판독 답).
 * - E2E 계정 AI 켜짐, AI 동의: 리셋이 넣는 지금 서버 버전(AI_CONSENT_VERSION)에 더해 사진이 든 문구 버전 2026-12-11 (B3-71, api-v3 15.2)
 *   → 사진으로 채우기를 누르면 바로 액션 시트 (design-v3 60.1)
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
    .values({ userId, kind: "ai", version: "2026-12-11" });
} finally {
  await close();
}
console.log("[성공] F3-65 시작 상태: AI 켜짐, AI 동의 2026-12-11");
