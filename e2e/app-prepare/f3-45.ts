/**
 * 캡처 묶음 captures/f3-45-settings(mobile/scripts/captures/f3-45-settings.yaml)의 시작 상태 (F3-45 6번, design-v3 35장 머리 3번).
 * 자동 담기가 켜진 E2E 관리자 계정과, 승인됐지만 자동 담기가 꺼진 사용자(서연, AI 꺼짐)의 설정을 같은 자리에서 찍는다.
 * 비밀번호는 account-api.ts의 CAPTURE_PASSWORD (개발 전용). 계정은 E2E용 로컬 DB에만 생긴다.
 */
import { resetE2eDatabase } from "../../db/e2e/prepare.ts";
import { adminCookie, applyWithEmail, approve } from "./account-api.ts";

await resetE2eDatabase();
await applyWithEmail("서연", "seoyeon@example.com");
await approve(await adminCookie(), "seoyeon@example.com");
console.log(
  "[성공] F3-45 설정 캡처 시작 상태: 관리자(자동 담기 켜짐), 승인된 서연(자동 담기 꺼짐)",
);
