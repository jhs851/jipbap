/**
 * 앱 Maestro 흐름 F3-32(mobile/.maestro/f3-32.yaml)의 시작 상태. 오늘 2026-12-08 고정 서버.
 * - ① 몸 정보 저장 동의함("e2e-test"), ② 없음, 몸 정보·몸무게 기록 없음
 * - 건강 앱 권한은 앱을 다시 설치해(flows.tsv reinstall yes) 아직 묻지 않은 상태로 시작한다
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
console.log("[성공] F3-32 시작 상태: ① 동의함, 몸 정보·몸무게 기록 없음");
