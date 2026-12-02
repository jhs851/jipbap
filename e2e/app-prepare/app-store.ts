/**
 * App Store 스크린샷(docs/design-v3/14-app-store.md 44.4)의 시작 상태. e2e/app-store-screenshots/run.ts가 서버(3100)를 띄운 뒤 부른다.
 * - 새 이메일 계정 하나(시험 사용자, screenshot@example.com)를 신청만 해 둔다 (승인 대기).
 *   승인·AI 켜기는 앱이 승인 대기를 본 뒤 run.ts가 한다 (온보딩은 대기 → 승인을 본 아이폰에만 나온다, 34.3).
 * - 손으로 더한 레시피·평가·기억해 둔 일정·상시 재고 바꾸기는 없다. 레시피는 승인 때 받는 기본 레시피뿐이다.
 * 비밀번호는 account-api.ts의 CAPTURE_PASSWORD (개발 전용). 계정은 E2E용 로컬 DB에만 생긴다.
 */
import { resetE2eDatabase } from "../../db/e2e/prepare.ts";
import { applyWithEmail } from "./account-api.ts";

await resetE2eDatabase();
await applyWithEmail("시험 사용자", "screenshot@example.com");
console.log("[성공] App Store 스크린샷 시작 상태: 시험 사용자 신청(승인 대기)");
