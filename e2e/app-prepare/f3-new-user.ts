/**
 * 캡처 묶음 captures/f3-new-user(mobile/scripts/captures/f3-new-user.yaml)의 시작 상태. 순서는 mobile/README.md.
 * - 새 사용자(new-user@example.com): 승인 대기. 흐름이 앱에서 승인 대기를 본 뒤 관리자 주소로 승인한다 → 온보딩(F3-09), AI 꺼짐(F3-08 2번)
 * - 하늘(ai-user@example.com): 승인됨, AI 켜짐, 동의 전 → 동의 시트(F3-08 3번)
 * 비밀번호는 account-api.ts의 CAPTURE_PASSWORD (개발 전용).
 */
import { resetE2eDatabase } from "../../db/e2e/prepare.ts";
import {
  adminCookie,
  applyWithEmail,
  approve,
  enableAi,
} from "./account-api.ts";

await resetE2eDatabase();
await applyWithEmail("새 사용자", "new-user@example.com");
await applyWithEmail("하늘", "ai-user@example.com");
const admin = await adminCookie();
await enableAi(admin, await approve(admin, "ai-user@example.com"));
console.log(
  "[성공] F3 새 사용자 캡처 시작 상태: 새 사용자(대기), 하늘(승인·AI 켜짐·동의 전)",
);
