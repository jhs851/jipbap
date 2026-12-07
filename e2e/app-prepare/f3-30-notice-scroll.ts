/**
 * 캡처 captures/f3-30-notice-scroll의 시작 상태. 오늘 2027-01-04(월) 고정 서버.
 * f3-30과 같고 오늘 건강 앱 기록(73.4 kg · 체지방률 18.2%)이 하나 더 있다 (기록 7줄, 지금 몸무게가 오늘이라 오래되지 않음):
 * 넣기 화면의 그날 기록 설명 줄(건강 앱, 체지방률이 지워짐, design-v3 49.3)과 완료 알림 줄과 함께 돌아올 때의 스크롤(48.2)
 */
import { connectE2e } from "../../db/e2e/connect.ts";
import { assertE2eMarker } from "../../db/e2e/marker.ts";
import { bodyProfiles, weightRecords } from "../../db/schema.ts";
import "./f3-30.ts";

const { db, close } = connectE2e();
try {
  await assertE2eMarker(db);
  // E2E DB에는 E2E 계정 하나뿐이다 (f3-30이 막 몸 정보를 넣었다)
  const [profile] = await db
    .select({ userId: bodyProfiles.userId })
    .from(bodyProfiles);
  if (profile === undefined) throw new Error("몸 정보가 없습니다");
  await db.insert(weightRecords).values({
    userId: profile.userId,
    date: "2027-01-04",
    weightKg: 73.4,
    bodyFatPct: 18.2,
    source: "health",
  });
} finally {
  await close();
}
console.log(
  "[성공] F3-30 알림 스크롤 시작 상태: 오늘 건강 앱 기록 73.4 kg · 체지방률 18.2% (기록 7줄)",
);
