/**
 * 앱 Maestro 흐름 F3-29(mobile/.maestro/f3-29-saved.yaml)와 캡처의 시작 상태. 오늘 2026-12-07(월) 고정 서버.
 * E2E 계정이 ① 동의함("e2e-test")이고 몸 정보가 이미 있다.
 * - 계산 예 차: 1996년생, 기초대사량 1,450 (잰 날 12.1, 그날 몸무게 60.0), 앉아서 지냄, 근력 운동 안 함, 유지.
 *   12.1 직접 몸무게 60.0. 저장된 키 175.0 cm는 건강 앱 출처, 성별 여 (기초대사량을 지우면 다시 묻는 값, F3-29 9번)
 * - 하루 기준 1,800 kcal · 165 g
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
await updateE2eSettings({ dailyKcal: 1800, dailyProteinG: 165 });
const { db, close } = connectE2e();
try {
  await assertE2eMarker(db);
  await db
    .insert(consentRecords)
    .values({ userId, kind: "body_storage", version: "e2e-test" });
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
  "[성공] F3-29 저장된 몸 정보 시작 상태: ① 동의함, 계산 예 차(기초대사량 1,450, 12.1 몸무게 60.0), 키 175.0 건강 앱",
);
