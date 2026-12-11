/**
 * v3 계정의 값 규칙 (B3-01·B3-03, docs/v3-auth-design.md 3장). 순수 함수만 둔다.
 */

/** 이메일은 앞뒤 공백을 떼고 소문자로 저장·비교한다 (`A@x.com `과 `a@x.com`은 같다, B3-01 3번). */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * 로그인한 사용자의 id (B3-02, 설계 1.7). 입구(data/access.ts의 resolveApiAccess)만 만든다.
 * data/ 함수가 이 타입을 받으면, 입구를 거치지 않은 글자를 사용자 id로 넘길 수 없다.
 */
export type UserId = string & { readonly __brand: "UserId" };

/** 계정 상태 (설계 1.2): 신청서 전(Apple·Google로 처음 들어옴) → 승인 대기 → 승인됨. 승인을 거두는 길은 없다 (B3-03 6번). */
export const ACCOUNT_STATUSES = ["incomplete", "pending", "approved"] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

/** 신청서의 이름 상한 (글자 수, 앞뒤 공백을 뗀 뒤). 설계 3장. */
export const APPLICANT_NAME_MAX = 30;

/**
 * 받는 처리방침·가입 동의 문구의 버전 (설계 7.1). 앱은 신청 때 자기가 보여 준 버전을 보내고, 서버는 보낸 버전 그대로 저장한다.
 * 문구를 바꿀 때: ① 새 버전을 여기에 더한다(옛 버전도 남김) ② 새 문구가 든 앱을 낸다 ③ 옛 앱이 다 사라지면 옛 버전을 뺀다.
 * 목록에 없는 버전을 보낸 신청은 outdated_version으로 거절된다 (앱이 업데이트 안내를 보인다).
 */
export const TERMS_VERSIONS: readonly string[] = ["2026-12-11"];

/**
 * 가장 새 가입 동의 문구 버전 = 처리방침 본문 끝 시행일 (B3-47 1번, 359행. 묶음 라 PO3-04로 2026-12-09, PO3-06 웹뷰로 2026-12-10, PO3-05 PC 확장 삭제로 2026-12-11). 앱이 신청 때 보낸다.
 * 옛 버전 2026-12-01·2026-12-07·2026-12-09·2026-12-10은 B3-59(M-21, 심바 2026-12-11, decisions 425행)에서 받는 목록에서 뺐다(3단계).
 * 그래서 빌드 8 같은 옛 앱의 새 신청은 outdated_version으로 거절되고 앱이 업데이트 안내를 보인다. 저장된 동의 버전은 신청 뒤 다시 보지 않는다.
 * 이미 승인된 사람에게 다시 받지 않는다 (Q-T3-5, 326행).
 */
export const TERMS_VERSION = "2026-12-11";

export type ApplicationField = "name" | "age14" | "terms";
export type ApplicationErrorCode = "required" | "too_long" | "outdated_version";
export type ApplicationError = {
  field: ApplicationField;
  code: ApplicationErrorCode;
};

export type ApplicationCheck =
  | { ok: true; name: string; termsVersion: string }
  | { ok: false; errors: ApplicationError[] };

/**
 * 신청서 검사 (B3-03 2번, docs/api-v3.md 2장 application_invalid).
 * - 이름: 앞뒤 공백을 뗀 뒤 1~30자. 글자 수는 코드 포인트로 센다(한글 한 글자 = 1, 이모지 한 개 = 1 이상).
 * - 만 14세 이상 확인: 정확히 true.
 * - 가입 동의: 받는 문구 버전(TERMS_VERSIONS) 가운데 하나. 아니면 outdated_version, 없으면 required. 받은 버전을 돌려준다(저장용).
 * 틀린 항목을 모두 돌려준다.
 */
export function checkApplication(input: {
  name: unknown;
  age14: unknown;
  termsVersion: unknown;
}): ApplicationCheck {
  const errors: ApplicationError[] = [];
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name === "") errors.push({ field: "name", code: "required" });
  else if ([...name].length > APPLICANT_NAME_MAX) {
    errors.push({ field: "name", code: "too_long" });
  }
  if (input.age14 !== true) errors.push({ field: "age14", code: "required" });
  if (typeof input.termsVersion !== "string" || input.termsVersion === "") {
    errors.push({ field: "terms", code: "required" });
  } else if (!TERMS_VERSIONS.includes(input.termsVersion)) {
    errors.push({ field: "terms", code: "outdated_version" });
  }
  return errors.length === 0
    ? { ok: true, name, termsVersion: input.termsVersion as string }
    : { ok: false, errors };
}
