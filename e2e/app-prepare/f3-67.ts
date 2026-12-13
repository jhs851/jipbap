/**
 * 앱 Maestro 흐름 F3-67(mobile/.maestro/f3-67.yaml)의 시작 상태. 가짜 AI 대본 e2e/ai-scripts/f3-65.json.
 * - E2E 계정 AI 켜짐, AI 동의는 리셋이 넣는 옛 버전(AI_CONSENT_VERSION = 2026-12-07, B3-71 1단계)뿐 → 지금 심바와 같은 상태.
 *   사진으로 채우기를 누르면 다시 동의 판 1 (design-v3 60.7)
 */
import { resetE2eDatabase } from "../../db/e2e/prepare.ts";

await resetE2eDatabase();
console.log("[성공] F3-67 시작 상태: AI 켜짐, AI 동의 2026-12-07만");
