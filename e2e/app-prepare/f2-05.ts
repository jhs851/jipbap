/**
 * 앱 Maestro 흐름 F2-05(mobile/.maestro/f2-05-1-2.yaml)의 시작 상태. 순서는 mobile/README.md "Maestro 흐름 돌리기".
 * 오늘 2026-12-06(일) 고정 서버. 이번 주(11.30) 확정, 월요일 점심 제육볶음 (화요일 점심 후보에 없어야 한다, SPEC 규칙 2).
 */
import { insertE2eWeekPlan, resetE2eDatabase } from "../../db/e2e/prepare.ts";

await resetE2eDatabase();
await insertE2eWeekPlan({
  weekStart: "2026-11-30",
  status: "confirmed",
  days: {
    mon: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
    tue: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "돼지 목살 구이 + 밥"],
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
console.log("[성공] F2-05 시작 상태: 2026-11-30 주 확정, 월 점심 제육볶음");
