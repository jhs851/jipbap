/**
 * 앱 Maestro 흐름 F3-70(mobile/.maestro/f3-70.yaml)의 시작 상태. 오늘 2026-12-06 고정 서버.
 * - E2E 계정 AI 켜짐, AI 동의는 리셋이 넣는 지금 서버 버전 (설정 AI 묶음 "켜짐")
 * - 말로 시키기 기록 동의 없음 (`/api/me` assistantLogConsent: none, version 2026-12-11 — B3-80)
 * - ① 몸 정보 저장 동의함("e2e-test", api-v3 8.2) → 몸 정보 화면 맨 아래 ① 묶음과 동의 거두기 (design-v3 47.4, F3-70 8번)
 * - 대화 0개 (대화 기록 빈 화면 + 모두 지우기 묶음, 46.5)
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
    .values({ userId, kind: "body_storage", version: "e2e-test" });
} finally {
  await close();
}
console.log(
  "[성공] F3-70 시작 상태: AI 켜짐·동의함, 기록 동의 없음, ① 동의함, 대화 0개",
);
