/**
 * 앱 캡처 흐름 captures/f3-28-states(mobile/scripts/captures/f3-28-states.yaml)의 시작 상태. 오늘 2026-12-07(월) 고정 서버.
 * 몸 정보 화면 동의 묶음의 상태별 모양 중 f3-28-sheets가 못 찍은 것 (design-v3 47.4, 47.13 F3-28 캡처 묶음):
 * - E2E 계정 AI 켜짐, AI 사용 동의는 거둠 (AI 동의 없음)
 * - ① 줄 버전이 받는 목록 밖("e2e-old") → outdated: 맨 위 알림, ① "다시 동의 필요"
 * - ② 동의함("e2e-test") → AI 동의가 없어 "동의함 · 지금은 보내지 않음". 거두면 "AI 동의 전"의 동의 안 함 줄
 * - 몸 정보는 F3-29 계산 예 차와 같다 (outdated에서도 저장된 몸 정보는 보인다)
 */
import { and, eq, isNull } from "drizzle-orm";
import { connectE2e } from "../../db/e2e/connect.ts";
import { assertE2eMarker } from "../../db/e2e/marker.ts";
import { resetE2eDatabase, updateE2eSettings } from "../../db/e2e/prepare.ts";
import {
  bodyProfiles,
  consentRecords,
  weightRecords,
} from "../../db/schema.ts";

const { userId } = await resetE2eDatabase();
await updateE2eSettings({ dailyKcal: 1800, dailyProteinG: 165 });
const { db, close } = connectE2e();
try {
  await assertE2eMarker(db);
  await db
    .update(consentRecords)
    .set({ withdrawnAt: new Date() })
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.kind, "ai"),
        isNull(consentRecords.withdrawnAt),
      ),
    );
  await db.insert(consentRecords).values([
    { userId, kind: "body_storage", version: "e2e-old" },
    { userId, kind: "body_ai", version: "e2e-test" },
  ]);
  await db.insert(bodyProfiles).values({
    userId,
    birthYear: 1996,
    sex: "female",
    heightCm: 175,
    heightSource: "health",
    activity: "sedentary",
    strengthTraining: false,
    goalKind: "maintain",
    goalSetOn: "2026-12-01",
    bmrKcal: 1450,
    bmrMeasuredOn: "2026-12-01",
    bmrWeightKg: 60,
  });
  await db.insert(weightRecords).values({
    userId,
    date: "2026-12-01",
    weightKg: 60,
    source: "manual",
  });
} finally {
  await close();
}
console.log(
  "[성공] F3-28 동의 상태 시작 상태: AI 켜짐·AI 동의 거둠, ① outdated(e2e-old), ② 동의함, 몸 정보 계산 예 차",
);
