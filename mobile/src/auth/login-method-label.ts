import type { MeView } from "../../../domain/api-responses.ts";

/** Apple이 이메일을 숨긴 중계 주소 */
function isAppleRelay(email: string): boolean {
  return email.toLowerCase().endsWith("@privaterelay.appleid.com");
}

/**
 * 로그인 방법 값 (design-v3 31.6 표, 34.2): 소셜 쪽을 먼저, 쉼표로. 이메일은 마지막에 ` · {이메일}`.
 * Apple 중계 주소면 `이메일 숨김`. 예: `이메일 · a@x.com`, `Apple · 이메일 숨김`, `Apple, 이메일 · a@x.com`.
 */
export function loginMethodLabel(
  me: Pick<MeView, "providers" | "email">,
): string {
  const names = [
    ...(me.providers.includes("apple") ? ["Apple"] : []),
    ...(me.providers.includes("google") ? ["Google"] : []),
    ...(me.providers.includes("email") ? ["이메일"] : []),
  ];
  const address = isAppleRelay(me.email) ? "이메일 숨김" : me.email;
  return `${names.join(", ")} · ${address}`;
}

/** 신청서의 보기 전용 칸 값 (31.5): 중계 주소면 이메일 숨김 */
export function displayEmail(email: string): string {
  return isAppleRelay(email) ? "이메일 숨김" : email;
}
