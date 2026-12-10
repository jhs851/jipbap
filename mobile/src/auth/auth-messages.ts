/**
 * 로그인·신청 화면의 문구 (docs/design-v3/01-account-entry.md 31장, 합니다체). 명세의 굵은 글자 그대로다.
 * `{운영자}`는 승인하는 사람의 호칭 OPERATOR(decisions: "심바"), `{문의 이메일}`은 빌드 설정 값이다 (31.1).
 */

/** 승인하는 사람을 부르는 이름 (31.1, decisions 2026-12-01 Q1 A) */
export const OPERATOR = "심바";

/**
 * 문의 이메일 (31.1, SB3-01 3번에서 만듦). 빌드 설정 `EXPO_PUBLIC_CONTACT_EMAIL`. 없으면 null (그때는 주소 복사 단추를 숨긴다).
 * 심바 개인 주소를 코드에 넣지 않는다.
 */
export function contactEmail(): string | null {
  const value = process.env.EXPO_PUBLIC_CONTACT_EMAIL;
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

export const LOGIN_TITLE = "집밥";
export const LOGIN_DESCRIPTION = `초대받은 사람만 쓰는 식단 앱입니다. 처음이면 신청하고, ${OPERATOR}가 승인하면 바로 쓸 수 있습니다.`;
export const LOGIN_FOOTER =
  "처음 계속하면 신청서를 씁니다. 신청서를 내지 않으면 받은 정보는 24시간 안에 지워집니다.";

export const SIGNING_IN = "로그인하는 중…";
export const OFFLINE =
  "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.";
export const SIGN_IN_FAILED =
  "로그인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
export const INVALID_CREDENTIALS =
  "이메일 또는 비밀번호가 맞지 않습니다. Apple이나 Google로 신청했다면 그 방법으로 로그인해 주세요.";
export const TEMPORARY_PASSWORD_EXPIRED = `임시 비밀번호는 만든 뒤 하루까지만 쓸 수 있습니다. ${OPERATOR}에게 새 임시 비밀번호를 받아 주세요.`;
export const OAUTH_LINK_ERROR =
  "이 이메일로 이미 신청한 계정이 있습니다. 처음에 쓴 방법으로 로그인해 주세요.";

/** 429: 남은 초를 분으로 올림 (1 이상). 머리글이 없으면 "잠시 뒤" (31.3) */
export function tooManyAttempts(
  retryAfterSeconds: number | null,
  what: "로그인 시도" | "신청",
): string {
  const head =
    what === "로그인 시도"
      ? "로그인 시도가 너무 많습니다."
      : "신청을 너무 여러 번 했습니다.";
  if (retryAfterSeconds === null) return `${head} 잠시 뒤 다시 해 주세요.`;
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `${head} ${minutes}분 뒤 다시 해 주세요.`;
}

export type SocialProvider = "apple" | "google";
export const PROVIDER_LABELS: Record<SocialProvider, string> = {
  apple: "Apple",
  google: "Google",
};

export function providerUnavailable(provider: SocialProvider): string {
  return `지금은 ${PROVIDER_LABELS[provider]}로 로그인할 수 없습니다. 다른 방법으로 로그인해 주세요.`;
}
export function invalidSocialToken(provider: SocialProvider): string {
  return `${PROVIDER_LABELS[provider]} 로그인을 확인하지 못했습니다. 다시 시도해 주세요.`;
}
export function socialSystemFailed(provider: SocialProvider): string {
  return provider === "apple"
    ? "Apple로 로그인하지 못했습니다. 아이폰 설정에서 Apple 계정에 로그인되어 있는지 확인해 주세요."
    : "Google로 로그인하지 못했습니다. 다시 시도해 주세요.";
}

/** 31.4 비밀번호를 잊었어요 */
export const FORGOT_TITLE = "비밀번호를 잊었나요?";
export function forgotBody(email: string): string {
  return `가입 메일이 없어 앱에서 비밀번호를 다시 정할 수 없습니다. ${email}로 연락하면 ${OPERATOR}가 임시 비밀번호를 만들어 드립니다. 임시 비밀번호로 로그인한 뒤 새 비밀번호를 정합니다.`;
}
export const CONTACT_COPIED = "문의 이메일 주소를 복사했습니다.";

/** 31.7 로그인 첫 화면의 안내 (401을 받았을 때, 마지막으로 안 상태로 짐작) */
export const ENDED_NOTICES = {
  pending:
    "신청이 받아들여지지 않아 신청 정보를 지웠습니다. 다시 신청할 수 있습니다.",
  incomplete:
    "신청서를 24시간 안에 내지 않아 받은 정보를 지웠습니다. 처음부터 다시 할 수 있습니다.",
  approved:
    "로그인이 끝나 다시 로그인해야 합니다. 저장하지 않은 입력은 사라졌습니다.",
} as const;

export const POLICY_OPEN_FAILED =
  "처리방침을 열지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

/** 31.5·31.8 비밀번호 규칙 문구 (api-v3 3.1: 8~128자) */
export const PASSWORD_REQUIRED = "비밀번호를 넣어 주세요.";
export const PASSWORD_TOO_SHORT = "비밀번호는 8자 이상이어야 합니다.";
export const PASSWORD_TOO_LONG = "비밀번호는 128자까지입니다.";

/** 31.8 새 비밀번호 정하기 */
export const NEW_PASSWORD_INTRO =
  "임시 비밀번호로 로그인했습니다. 계속 쓰려면 새 비밀번호를 정해 주세요.";
export const TEMPORARY_PASSWORD_REQUIRED = "임시 비밀번호를 넣어 주세요.";
export const NEW_PASSWORD_SAME = "임시 비밀번호와 다른 비밀번호를 정해 주세요.";
export const TEMPORARY_PASSWORD_WRONG = "임시 비밀번호가 맞지 않습니다.";
export const OFFLINE_CHANGE_PASSWORD =
  "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.";
export const CHANGE_PASSWORD_FAILED =
  "비밀번호를 바꾸지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

/** 31.5 신청서 */
export const APPLY_EMAIL_REQUIRED = "이메일을 넣어 주세요.";
export const APPLY_EMAIL_FORMAT =
  "이메일 주소 모양이 맞지 않습니다. 예: name@example.com";
export const APPLY_NAME_REQUIRED = `${OPERATOR}가 알아볼 이름을 넣어 주세요.`;
export function applyNameTooLong(length: number): string {
  return `이름은 30자까지입니다. 지금 ${length}자입니다.`;
}
export const APPLY_AGE_REQUIRED = "만 14세 이상만 신청할 수 있습니다.";
export const APPLY_TERMS_REQUIRED = "처리방침에 동의해야 신청할 수 있습니다.";
export const APPLY_TERMS_OUTDATED =
  "처리방침이 바뀌어 이 버전의 앱으로는 신청할 수 없습니다. 앱을 업데이트한 뒤 다시 신청해 주세요.";
export const APPLY_EMAIL_IN_USE =
  "이미 이 이메일로 신청한 계정이 있습니다. 처음에 쓴 방법(이메일, Apple, Google)으로 로그인해 주세요.";
export const APPLY_FAILED = "신청하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
export const APPLY_NAME_PLACEHOLDER = `${OPERATOR}가 알아볼 이름`;
export const APPLY_NAME_FOOTER = `승인할 때 ${OPERATOR}가 이 이름으로 알아봅니다. 30자까지.`;

/** 31.6 승인 대기 */
export const PENDING_TITLE = "승인을 기다리고 있습니다";
export const PENDING_BODY = `${OPERATOR}가 신청을 확인하고 승인하면 바로 쓸 수 있습니다. 승인 알림은 따로 오지 않습니다. 앱을 다시 열거나 이 화면을 아래로 당기면 바뀐 상태가 보입니다.`;
export const PENDING_STILL = "아직 승인 전입니다.";
export const PENDING_CHECK_FAILED =
  "상태를 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
export const CANCEL_TITLE = "신청을 취소할까요?";
export const CANCEL_BODY =
  "계정과 신청 내용이 바로 지워지고 되돌릴 수 없습니다. 다시 쓰려면 처음부터 신청해야 합니다.";
export const CANCEL_DONE = "신청을 취소하고 계정을 지웠습니다.";

/** 31.10 계정 지우기 흐름 */
export const PASSWORD_CONFIRM_TITLE = "비밀번호 확인";
export const PASSWORD_CONFIRM_BODY = "계정을 지우려면 비밀번호를 넣어 주세요.";
export const REAUTH_TITLE = "본인 확인";
export function reauthBody(provider: SocialProvider): string {
  return `계정을 지우려면 ${PROVIDER_LABELS[provider]}로 한 번 더 로그인해 주세요.`;
}
export const DELETE_WRONG_PASSWORD = "비밀번호가 맞지 않아 지우지 않았습니다.";
export const DELETE_REAUTH_REQUIRED =
  "본인 확인이 끝나지 않아 지우지 않았습니다. 다시 해 주세요.";
export const DELETE_OFFLINE =
  "서버에 연결하지 못해 지우지 않았습니다. 인터넷 연결을 확인하고 다시 해 주세요.";
export const DELETE_FAILED = "지우지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

/** 34.2 내 계정 */
export const SIGN_OUT_TITLE = "로그아웃할까요?";
/** 34.2 로그아웃 경고창 본문. 자동 담기가 켜진 사람은 앱 안 쿠팡 로그인 문장이 든 본문 (design-v3 54.10, F3-47 4번) */
export const SIGN_OUT_BODY = {
  plain:
    "이 아이폰의 위젯 내용과 예약한 알림이 지워집니다. 데이터는 서버에 남아 다시 로그인하면 그대로입니다.",
  withCoupang:
    "이 아이폰의 위젯 내용과 예약한 알림, 앱 안 쿠팡 로그인이 지워집니다. 데이터는 서버에 남아 다시 로그인하면 그대로입니다.",
} as const;
export const CONTACT_FOOTER =
  "내 정보의 사본이나 처리 멈춤을 원하면 문의 이메일로 보내 주세요.";

/** 계정 삭제 (design-v3 34.2) */
export const ACCOUNT_DELETE_BODY =
  "식단, 레시피, 재료와 저장한 쿠팡 상품, 평가, 기억해 둔 일정, 설정, 몸 정보와 몸무게 기록, AI 대화 기록이 모두 바로 지워지고 되돌릴 수 없습니다. 계정을 지운 뒤에도, 지우기 전에 만든 암호화 백업에 각각 만든 날부터 최대 90일 남을 수 있습니다. 백업은 장애 때 서비스를 되살리는 데만 씁니다.";
export const ACCOUNT_DELETE = {
  user: {
    title: "계정을 지울까요?",
    body: ACCOUNT_DELETE_BODY,
    keep: "취소",
    destroy: "지우기",
  },
  admin: {
    title: "관리자 계정을 지울까요?",
    body: `이 계정을 지우면 새 신청을 승인하고 AI를 켜고 끌 사람이 없어집니다. 다른 사용자는 지금처럼 쓰지만, 다시 관리자를 두려면 서버에서 손으로 고쳐야 합니다.\n${ACCOUNT_DELETE_BODY}`,
    keep: "취소",
    destroy: "그래도 지우기",
  },
} as const;
export const ACCOUNT_DELETE_FOOTER =
  "계정과 식단·레시피·평가·설정·몸 정보·대화 기록이 모두 지워집니다.";
export const ACCOUNT_DELETED = "계정과 모든 데이터를 지웠습니다.";

/** 온보딩 (design-v3 34.3) */
export const ONBOARDING_TITLE = "승인됐습니다";
export const ONBOARDING_BODY =
  "기본 레시피 19개가 들어 있어 바로 다음 주 식단을 짤 수 있습니다. 하루 기준과 싫어하는 재료를 지금 넣거나, 건너뛰고 나중에 설정에서 바꿀 수 있습니다.";
export const ONBOARDING_DISLIKED_FOOTER =
  "일요일 자동 초안은 이 문장에 걸리는 레시피를 빼고 만듭니다.";
export const ONBOARDING_SKIP_NOTE =
  "건너뛰면 지금 보이는 값으로 시작합니다. 나중에 설정에서 바꿀 수 있습니다.";
