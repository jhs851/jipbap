import "server-only";

/**
 * 처리방침 문서를 읽는다 (F3-12). 페이지(app/privacy/page.tsx)는 빌드할 때 미리 그려지므로, 이 파일은 빌드 때 한 번 읽힌다.
 * 그래서 문서를 고치면 다음 배포에 페이지가 따라 바뀐다 (README "처리방침 페이지").
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type PrivacyPolicy,
  readPrivacyPolicy,
} from "../domain/privacy-policy.ts";

export const PRIVACY_POLICY_PATH = "docs/privacy-policy.md";

export function loadPrivacyPolicy(): PrivacyPolicy {
  return readPrivacyPolicy(
    readFileSync(join(process.cwd(), PRIVACY_POLICY_PATH), "utf8"),
  );
}
