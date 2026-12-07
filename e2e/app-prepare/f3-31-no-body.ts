/**
 * 캡처 묶음 F3-31 ① 없음(mobile/scripts/captures/f3-31-no-body.yaml)의 시작 상태. 오늘 2026-12-07(월) 고정 서버, 가짜 AI 대본 e2e/ai-scripts/f3-31.json.
 * - E2E 계정 AI 켜짐·AI 사용 동의함, ① 몸 정보 저장 동의 없음, ② 없음 (몸 정보 일을 시키면 사유 body_consent_required, design-v3 50.2 끝 줄)
 * - 몸 정보·몸무게 기록 없음, 하루 기준 1,800 · 165
 */
import { resetE2eDatabase, updateE2eSettings } from "../../db/e2e/prepare.ts";

await resetE2eDatabase();
await updateE2eSettings({ dailyKcal: 1800, dailyProteinG: 165 });
console.log(
  "[성공] F3-31 ① 없음 시작 상태: ① 없음, ② 없음, 몸 정보 없음, 기준 1,800·165",
);
