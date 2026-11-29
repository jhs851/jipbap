/**
 * 앱 Maestro 흐름 F2-04(mobile/.maestro/f2-04-1-3.yaml)의 시작 상태. 순서는 mobile/README.md "Maestro 흐름 돌리기".
 * 오늘 2026-12-06(일) 고정 서버. 이번 주(11.30)는 식단 없음, 다음 주(12.7)는 수요일 저녁 외식이 있는 초안.
 */
import { insertE2eWeekPlan, resetE2eDatabase } from "../../db/e2e/prepare.ts";

await resetE2eDatabase();
await insertE2eWeekPlan({
  weekStart: "2026-12-07",
  status: "draft",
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
console.log(
  "[성공] F2-04 시작 상태: 2026-11-30 주 식단 없음, 2026-12-07 주 초안",
);
