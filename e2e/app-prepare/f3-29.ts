/**
 * 앱 Maestro 흐름 F3-29(mobile/.maestro/f3-29-*.yaml)의 시작 상태. 순서는 mobile/README.md.
 * 오늘 2026-12-07(월) 고정 서버 (계산 예 가~타가 이 날을 쓴다, tickets-v3 묶음 나 계산 예).
 * - E2E 계정: 하루 기준 1,800 kcal · 165 g, 이번 주(12.7) 확정 식단, 몸 정보 동의 둘 없음
 *   12.5(토) 직접 몸무게 73.6 kg (① 동의 전에는 보이지 않고, 동의하면 입력 화면의 "마지막 기록", F3-29 10번)
 * - 새 사용자(new-user@example.com): 승인 대기. 흐름이 대기 화면을 본 뒤 승인한다 (온보딩은 대기 → 승인을 본 아이폰에만, 34.3), AI 꺼짐 → 온보딩 (F3-29 1번). 비밀번호는 account-api.ts의 CAPTURE_PASSWORD
 */
import { connectE2e } from "../../db/e2e/connect.ts";
import { assertE2eMarker } from "../../db/e2e/marker.ts";
import {
  insertE2eWeekPlan,
  resetE2eDatabase,
  updateE2eSettings,
} from "../../db/e2e/prepare.ts";
import { weightRecords } from "../../db/schema.ts";
import { applyWithEmail } from "./account-api.ts";

const { userId } = await resetE2eDatabase();
await updateE2eSettings({ dailyKcal: 1800, dailyProteinG: 165 });
await insertE2eWeekPlan({
  weekStart: "2026-12-07",
  status: "confirmed",
  days: {
    mon: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
    tue: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "eat_out"],
    thu: [
      "소고기 등심 + 밥",
      "셰이크 2스쿱 + 바나나",
      "닭가슴살 스테이크 + 밥",
    ],
    fri: ["차돌박이 숙주볶음 + 밥", "셰이크 2스쿱 + 사과", "연어 구이 + 밥"],
    sat: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
  },
});
const { db, close } = connectE2e();
try {
  await assertE2eMarker(db);
  await db.insert(weightRecords).values({
    userId,
    date: "2026-12-05",
    weightKg: 73.6,
    source: "manual",
  });
} finally {
  await close();
}
await applyWithEmail("새 사용자", "new-user@example.com");
console.log(
  "[성공] F3-29 시작 상태: E2E 계정(1,800·165, 이번 주 확정, 12.5 몸무게 73.6, 동의 없음), 새 사용자(승인 대기)",
);
