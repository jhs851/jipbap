/**
 * 새 비밀번호 검사 (design-v3 31.5·31.8, api-v3 3.1: 8~128자). 서버와 같은 규칙이다.
 * 비밀번호는 앞뒤 공백을 떼지 않는다 (공백도 비밀번호 글자다). 글자 수는 코드 포인트로 센다.
 */
import {
  PASSWORD_REQUIRED,
  PASSWORD_TOO_LONG,
  PASSWORD_TOO_SHORT,
} from "./auth-messages";

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export function newPasswordError(password: string): string | undefined {
  if (password === "") return PASSWORD_REQUIRED;
  const length = [...password].length;
  if (length < PASSWORD_MIN) return PASSWORD_TOO_SHORT;
  if (length > PASSWORD_MAX) return PASSWORD_TOO_LONG;
  return undefined;
}
