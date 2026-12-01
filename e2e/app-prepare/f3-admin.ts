/**
 * 캡처 묶음 captures/f3-admin(mobile/scripts/captures/f3-admin.yaml)의 시작 상태. 순서는 mobile/README.md.
 * E2E 관리자 계정(api-v3 4.4)으로 들어가 사용자 관리(F3-06·07), 내 계정(F3-05), 확장 연결(design-v3 35.2)을 찍는다.
 * 신청 2건(민지 이메일, 준호 이메일)과 승인된 사용자 1명(서연, AI 켜짐)을 만든다.
 */
import { resetE2eDatabase } from "../../db/e2e/prepare.ts";
import {
  adminCookie,
  applyWithEmail,
  approve,
  enableAi,
} from "./account-api.ts";

await resetE2eDatabase();
await applyWithEmail("서연", "seoyeon@example.com");
await applyWithEmail("민지", "minji@example.com");
await applyWithEmail("준호", "junho@example.com");
const admin = await adminCookie();
await enableAi(admin, await approve(admin, "seoyeon@example.com"));
console.log(
  "[성공] F3 관리자 캡처 시작 상태: 신청 2건(민지·준호), 승인된 사용자 서연(AI 켜짐)",
);
