/**
 * 캡처 captures/f3-71-notice의 시작 상태. 오늘 2026-12-06 고정 서버. 이번 주(11.30) 식단 없음.
 * 시드 풀은 기본 기준에서 모든 날이 맞아 알림이 나오지 않으므로, 단백질 기준을 시드 메뉴로는 닿을 수 없게 높여(190 g은 모든 날이 맞았다) 기준을 못 맞춘 날이 생기게 한다 (design-v3 61.4, v2 2.7 5번).
 */
import { resetE2eDatabase, updateE2eSettings } from "../../db/e2e/prepare.ts";

await resetE2eDatabase();
await updateE2eSettings({ dailyKcal: 1800, dailyProteinG: 300 });
console.log("[성공] F3-71 시작 상태: 이번 주 식단 없음, 단백질 기준 300 g");
