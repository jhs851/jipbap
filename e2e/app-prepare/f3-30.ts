/**
 * 앱 Maestro 흐름 F3-30(mobile/.maestro/f3-30-3-4.yaml)과 캡처 captures/f3-30-screens의 시작 상태. 오늘 2027-01-04(월) 고정 서버.
 * E2E 계정이 ① 동의함("e2e-test")이고 몸 정보는 계산 예 가(2026-12-07에 정함):
 * - 1991년생 남, 키 175.0(직접), 앉아서 지냄, 근력 운동 함, 감량 5 kg·13주 → 목표 몸무게 70.0, 목표 날짜 2027-03-08
 * - 지금 기준 2,140 kcal · 150 g (가를 그날 적용한 값)
 * - 몸무게 기록 6줄. 지금 몸무게는 12.7 75.0(직접)이라 오늘 기준 오래된 몸무게(14일 넘음)
 *   12.5는 건강 앱 줄(체지방률 포함), 11.24까지 6줄이라 몸 정보 화면은 5줄 + 모두 보기 (6) (design-v3 49.1)
 * 지금 몸무게 73.0을 넣고 다시 계산하면 계산 예 파(2,160 kcal · 146 g, api-v3 8.13)
 */
import { connectE2e } from "../../db/e2e/connect.ts";
import { assertE2eMarker } from "../../db/e2e/marker.ts";
import { resetE2eDatabase, updateE2eSettings } from "../../db/e2e/prepare.ts";
import {
  bodyProfiles,
  consentRecords,
  weightRecords,
} from "../../db/schema.ts";

const { userId } = await resetE2eDatabase();
await updateE2eSettings({ dailyKcal: 2140, dailyProteinG: 150 });
const { db, close } = connectE2e();
try {
  await assertE2eMarker(db);
  await db
    .insert(consentRecords)
    .values({ userId, kind: "body_storage", version: "e2e-test" });
  await db.insert(bodyProfiles).values({
    userId,
    birthYear: 1991,
    sex: "male",
    heightCm: 175,
    heightSource: "manual",
    activity: "sedentary",
    strengthTraining: true,
    goalKind: "lose",
    goalAmountKg: 5,
    goalWeeks: 13,
    goalSetOn: "2026-12-07",
    goalTargetWeightKg: 70,
    goalTargetDate: "2027-03-08",
  });
  await db.insert(weightRecords).values([
    { userId, date: "2026-12-07", weightKg: 75, source: "manual" },
    {
      userId,
      date: "2026-12-05",
      weightKg: 75.4,
      bodyFatPct: 22.1,
      source: "health",
    },
    { userId, date: "2026-12-03", weightKg: 75.6, source: "manual" },
    { userId, date: "2026-11-30", weightKg: 75.9, source: "manual" },
    { userId, date: "2026-11-27", weightKg: 76, source: "health" },
    {
      userId,
      date: "2026-11-24",
      weightKg: 76.2,
      skeletalMuscleKg: 33.5,
      source: "manual",
    },
  ]);
} finally {
  await close();
}
console.log(
  "[성공] F3-30 시작 상태: ① 동의함, 계산 예 가(목표 70.0·2027-03-08), 기준 2,140·150, 몸무게 기록 6줄(지금 12.7 75.0, 오래됨)",
);
