/**
 * 앱 Maestro 흐름 F3-31(mobile/.maestro/f3-31.yaml)의 시작 상태. 오늘 2026-12-07(월) 고정 서버, 가짜 AI 대본 e2e/ai-scripts/f3-31.json.
 * - E2E 계정 AI 켜짐·AI 사용 동의함, ① 몸 정보 저장 동의함("e2e-test"), ② 몸 정보 AI 전송 동의 없음 (첫 몸 정보 일에서 ② 내용으로 바뀐다)
 * - 몸 정보·몸무게 기록 없음, 하루 기준 1,800 · 165 (계산 예 가를 처음 넣으면 2,140 · 150)
 */
import { connectE2e } from "../../db/e2e/connect.ts";
import { assertE2eMarker } from "../../db/e2e/marker.ts";
import { resetE2eDatabase, updateE2eSettings } from "../../db/e2e/prepare.ts";
import { consentRecords } from "../../db/schema.ts";

const { userId } = await resetE2eDatabase();
await updateE2eSettings({ dailyKcal: 1800, dailyProteinG: 165 });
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
  "[성공] F3-31 시작 상태: ① 동의함, ② 없음, 몸 정보 없음, 기준 1,800·165",
);
