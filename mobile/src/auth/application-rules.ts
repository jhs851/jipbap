/**
 * 신청서를 앱이 먼저 검사한다 (design-v3 31.5 표, F3-04 1번: 걸리면 서버에 보내지 않는다). 서버와 같은 규칙이다.
 * 이메일·이름은 앞뒤 공백을 뗀 값으로 보고, 비밀번호는 그대로 본다. 이름 글자 수는 코드 포인트로 센다.
 */
import { APPLICANT_NAME_MAX } from "../../../domain/account.ts";
import {
  APPLY_AGE_REQUIRED,
  APPLY_EMAIL_FORMAT,
  APPLY_EMAIL_REQUIRED,
  APPLY_NAME_REQUIRED,
  APPLY_TERMS_REQUIRED,
  applyNameTooLong,
} from "./auth-messages";
import { newPasswordError } from "./password-rules";

export type ApplicationField =
  | "email"
  | "password"
  | "name"
  | "age14"
  | "terms";
export type ApplicationErrors = Partial<Record<ApplicationField, string>>;

/** 화면 위에서 아래 순서 (첫 번째 걸린 칸으로 포커스·스크롤) */
export const APPLICATION_FIELD_ORDER: readonly ApplicationField[] = [
  "email",
  "password",
  "name",
  "age14",
  "terms",
];

export type ApplicationDraft = {
  email: string;
  password: string;
  name: string;
  age14: boolean;
  terms: boolean;
};

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function checkApplicationDraft(
  draft: ApplicationDraft,
  withCredentials: boolean,
): ApplicationErrors {
  const errors: ApplicationErrors = {};
  if (withCredentials) {
    const email = draft.email.trim();
    if (email === "") errors.email = APPLY_EMAIL_REQUIRED;
    else if (!EMAIL_SHAPE.test(email)) errors.email = APPLY_EMAIL_FORMAT;
    const password = newPasswordError(draft.password);
    if (password !== undefined) errors.password = password;
  }
  const name = draft.name.trim();
  const length = [...name].length;
  if (name === "") errors.name = APPLY_NAME_REQUIRED;
  else if (length > APPLICANT_NAME_MAX) errors.name = applyNameTooLong(length);
  if (!draft.age14) errors.age14 = APPLY_AGE_REQUIRED;
  if (!draft.terms) errors.terms = APPLY_TERMS_REQUIRED;
  return errors;
}

export function firstErrorField(
  errors: ApplicationErrors,
): ApplicationField | null {
  return (
    APPLICATION_FIELD_ORDER.find((field) => errors[field] !== undefined) ?? null
  );
}
