/**
 * 앱 Maestro 흐름 F2-10·F2-11(mobile/.maestro/f2-10-1.yaml, f2-11-1.yaml)의 시작 상태: 시드 직후 (레시피 19개).
 * 순서는 mobile/README.md "Maestro 흐름 돌리기".
 */
import { resetE2eDatabase } from "../../db/e2e/prepare.ts";

await resetE2eDatabase();
console.log("[성공] F2-10·F2-11 시작 상태: 시드 직후");
