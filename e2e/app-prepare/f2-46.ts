/**
 * 앱 Maestro 흐름 F2-46(mobile/.maestro/f2-46-1.yaml)의 시작 상태. 순서는 mobile/README.md.
 * 오늘 2026-12-06(일) 고정 서버. 식단은 모두 없음. 기억해 둔 일정(B2-41 1번처럼 4주 범위):
 * 12.7 주 수요일 저녁 외식, 12.14 주 수요일 저녁 외식, 12.21 주 화요일 점심 스킵·수요일 저녁 외식, 12.28 주 수요일 저녁 외식.
 * 기억이 생기는 길은 대화 적용뿐이라(api-v2 4.8) 표에 바로 넣는다.
 */

import { connectE2e } from "../../db/e2e/connect.ts";
import { assertE2eMarker } from "../../db/e2e/marker.ts";
import { resetE2eDatabase } from "../../db/e2e/prepare.ts";
import { rememberedMeals } from "../../db/schema.ts";

const { userId } = await resetE2eDatabase();
const { db, close } = connectE2e();
try {
  await assertE2eMarker(db);
  await db.insert(rememberedMeals).values([
    {
      date: "2026-12-09",
      slot: "dinner",
      weekStart: "2026-12-07",
      kind: "eat_out",
      userId,
    },
    {
      date: "2026-12-16",
      slot: "dinner",
      weekStart: "2026-12-14",
      kind: "eat_out",
      userId,
    },
    {
      date: "2026-12-22",
      slot: "lunch",
      weekStart: "2026-12-21",
      kind: "skip",
      userId,
    },
    {
      date: "2026-12-23",
      slot: "dinner",
      weekStart: "2026-12-21",
      kind: "eat_out",
      userId,
    },
    {
      date: "2026-12-30",
      slot: "dinner",
      weekStart: "2026-12-28",
      kind: "eat_out",
      userId,
    },
  ]);
} finally {
  await close();
}
console.log(
  "[성공] F2-46 시작 상태: 식단 없음, 12.7~12.28 주에 기억해 둔 일정 5개",
);
