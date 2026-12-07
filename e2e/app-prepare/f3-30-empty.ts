/**
 * 캡처 captures/f3-30-empty의 시작 상태. 오늘 2027-01-04(월) 고정 서버.
 * f3-30과 같고 몸무게 기록만 없다: 몸 정보 화면 지금 몸무게 "기록 없음", 몸무게 기록 빈 화면,
 * 다시 계산은 추천 기준 화면의 몸무게 없음 (design-v3 49.1·49.2·49.4)
 */
import { connectE2e } from "../../db/e2e/connect.ts";
import { assertE2eMarker } from "../../db/e2e/marker.ts";
import { weightRecords } from "../../db/schema.ts";
import "./f3-30.ts";

const { db, close } = connectE2e();
try {
  await assertE2eMarker(db);
  // E2E DB에는 E2E 계정 하나뿐이다 (f3-30이 막 초기화했다)
  await db.delete(weightRecords);
} finally {
  await close();
}
console.log("[성공] F3-30 빈 기록 시작 상태: 몸무게 기록 0줄");
