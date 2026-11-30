/**
 * 앱 Maestro 흐름 F2-37(mobile/.maestro/f2-37-1-4.yaml)의 시작 상태. 순서는 mobile/README.md "Maestro 흐름 돌리기".
 * 오늘 2026-12-06(일) 고정 서버. 이번 주(11.30)·다음 주(12.7) 모두 식단 없음, 기억해 둔 일정 없음.
 */
import { resetE2eDatabase } from "../../db/e2e/prepare.ts";

await resetE2eDatabase();
console.log("[성공] F2-37 시작 상태: 2026-11-30·2026-12-07 주 식단 없음");
