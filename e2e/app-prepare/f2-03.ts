/**
 * 앱 Maestro 흐름 F2-03(mobile/.maestro/f2-03-*.yaml)의 시작 상태를 E2E용 로컬 DB에 만든다.
 * 웹 E2E와 같은 준비 함수(db/e2e/prepare.ts)를 Node에서 직접 부른다 (docs/api-v2.md 7.2).
 *
 * 실행: E2E용 DB(`pnpm e2e:db`)와 오늘을 2026-12-06(일)로 고정한 서버(포트 3100)가 떠 있을 때
 *   node e2e/app-prepare/f2-03.ts
 * 순서는 mobile/README.md "Maestro 흐름 돌리기".
 */
import { insertE2eWeekPlan, resetE2eDatabase } from "../../db/e2e/prepare.ts";

await resetE2eDatabase();

// 이번 주(오늘 2026-12-06 기준): 확정. 월요일은 F2-03 1번의 예(1,685 kcal / 161 g, 기준 충족)
await insertE2eWeekPlan({
  weekStart: "2026-11-30",
  status: "confirmed",
  days: {
    mon: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "돼지 목살 구이 + 밥"],
    tue: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "차돌박이 숙주볶음 + 밥"],
    wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "연어 구이 + 밥"],
    thu: ["차돌박이 숙주볶음 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    fri: ["소고기 등심 + 밥", "셰이크 2스쿱 + 사과", "eat_out"],
    sat: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "skip"],
    sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
  },
});

// 다음 주: 초안. F2-03 3번의 예(월 점심 제육볶음, 일 점심 치팅, 수 저녁 외식)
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

console.log("[성공] F2-03 시작 상태: 2026-11-30 주 확정, 2026-12-07 주 초안");
