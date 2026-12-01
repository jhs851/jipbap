/** 사용자 관리 문구 (docs/design-v3/02-admin.md 32장). 명세의 굵은 글자 그대로다. */

export const ADMIN_TITLE = "사용자 관리";
export const USAGE_FOOTER =
  "이번 달은 한국 시간 1일 0시부터 셉니다. 금액은 대략입니다.";
export const NO_APPLICANTS = "기다리는 신청이 없습니다.";
export const OFFLINE_CHANGE =
  "서버에 연결하지 못해 바꾸지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.";
export const NOT_ADMIN = "이 계정은 사용자 관리를 할 수 없습니다.";
export const APPLICANT_GONE =
  "이 신청은 이미 없습니다. 목록을 새로 불러왔습니다.";
export const USER_GONE =
  "이 사용자를 찾지 못했습니다. 목록을 새로 불러왔습니다.";

export function approveAlert(name: string) {
  return {
    title: `${name}님을 승인할까요?`,
    body: "승인하면 기본 레시피 19개로 식단을 쓰기 시작합니다. 승인은 되돌릴 수 없습니다. AI는 꺼진 채로 시작합니다.",
    ok: "승인",
  };
}
export function rejectAlert(name: string) {
  return {
    title: `${name}님의 신청을 거절할까요?`,
    body: "계정과 신청 정보를 바로 지웁니다. 지우면 되돌릴 수 없습니다. 거절 이유는 그 사람에게 보이지 않고, 그 사람은 다시 신청할 수 있습니다.",
    ok: "거절",
  };
}
export const DECISION = {
  approve: {
    busy: "승인하는 중…",
    done: (name: string) => `${name}님을 승인했습니다.`,
    failed: "승인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
  },
  reject: {
    busy: "거절하는 중…",
    done: (name: string) => `${name}님의 신청을 거절하고 지웠습니다.`,
    failed: "거절하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
  },
} as const;

export function aiOnAlert(name: string) {
  return {
    title: `${name}님에게 AI를 켤까요?`,
    body: "켜면 이 사람이 대화와 레시피 초안을 쓸 때마다 AI 비용이 듭니다. 사용량은 이 화면에서 볼 수 있습니다. 이 사람이 AI를 처음 쓸 때, 문장과 식단이 미국의 AI 회사로 간다는 동의를 따로 받습니다.",
    ok: "켜기",
  };
}
export const AI_SWITCH_FAILED = {
  on: "AI를 켜지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
  off: "AI를 끄지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
} as const;

export function temporaryPasswordAlert(name: string) {
  return {
    title: `${name}님의 임시 비밀번호를 만들까요?`,
    body: "지금 비밀번호는 바로 쓸 수 없게 되고, 이 사람의 모든 기기에서 로그인이 끝납니다. 임시 비밀번호는 한 번만 보이고, 만든 뒤 하루가 지나면 쓸 수 없습니다.",
    ok: "만들기",
  };
}
export const MAKE_TEMPORARY_PASSWORD = "임시 비밀번호 만들기";
export const MAKING_TEMPORARY_PASSWORD = "만드는 중…";
export const NO_PASSWORD_LOGIN =
  "이 사람은 Apple·Google로만 로그인해 비밀번호가 없습니다.";
export const TEMPORARY_PASSWORD_FAILED =
  "임시 비밀번호를 만들지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
export const TEMPORARY_PASSWORD_SHEET_TITLE = "임시 비밀번호";
export function temporaryPasswordBody(name: string, until: string) {
  return `${name}님에게 이 임시 비밀번호를 전해 주세요. ${until}까지 쓸 수 있습니다. 이 사람은 로그인한 뒤 바로 새 비밀번호를 정합니다.`;
}
export const COPY = "복사";
export const COPIED = "복사했습니다";
export const TEMPORARY_PASSWORD_NOTE =
  "이 창을 닫으면 다시 볼 수 없습니다. 잊었으면 새로 만들면 됩니다.";
export function temporaryPasswordDone(until: string) {
  return `임시 비밀번호를 만들었습니다. ${until}까지 쓸 수 있습니다.`;
}
