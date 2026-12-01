/**
 * v3 계정 캡처 묶음의 시작 상태를 서버 주소로 만든다 (docs/api-v3.md 3.1·3.2). 앱과 같은 요청이라 서버가 정한 규칙을 그대로 거친다.
 * maestro.sh가 서버(3100)를 띄운 뒤 부른다. 계정은 E2E용 로컬 DB에만 생기고, 값은 모두 개발 전용이다.
 */
import { E2E_ACCOUNT } from "../../db/e2e/account.ts";
import { TERMS_VERSION } from "../../domain/account.ts";

const BASE_URL = "http://127.0.0.1:3100";
/** 캡처용 계정의 비밀번호 (개발 전용) */
export const CAPTURE_PASSWORD = "capture-pass-1";

async function post(
  path: string,
  body: unknown,
  cookie?: string,
  method = "POST",
): Promise<Response> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "expo-origin": "jipbap://",
      ...(cookie === undefined ? {} : { Cookie: cookie }),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(
      `${method} ${path}: ${response.status} ${await response.text()}`,
    );
  }
  return response;
}

function cookieOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}

/** 이메일로 신청한다 (승인 대기). 돌려준 값은 그 사람의 세션 쿠키 */
export async function applyWithEmail(
  name: string,
  email: string,
): Promise<string> {
  const response = await post("/api/auth/sign-up/email", {
    email,
    password: CAPTURE_PASSWORD,
    name,
    age14: true,
    termsVersion: TERMS_VERSION,
  });
  return cookieOf(response);
}

/** E2E 관리자 계정의 세션 쿠키 */
export async function adminCookie(): Promise<string> {
  const { email, password } = E2E_ACCOUNT;
  return cookieOf(await post("/api/auth/sign-in/email", { email, password }));
}

async function applicantId(admin: string, email: string): Promise<string> {
  const response = await fetch(`${BASE_URL}/api/admin/applicants`, {
    headers: { Cookie: admin, "expo-origin": "jipbap://" },
  });
  const body = (await response.json()) as {
    view: { userId: string; email: string }[];
  };
  const found = body.view.find((applicant) => applicant.email === email);
  if (found === undefined) throw new Error(`신청자를 찾지 못함: ${email}`);
  return found.userId;
}

/** 신청자를 승인한다. 돌려준 값은 그 사람의 사용자 id */
export async function approve(admin: string, email: string): Promise<string> {
  const userId = await applicantId(admin, email);
  await post(`/api/admin/applicants/${userId}/approve`, {}, admin);
  return userId;
}

/** 승인된 사용자의 AI를 켠다 (첫 사용 동의는 아직 없음) */
export async function enableAi(admin: string, userId: string): Promise<void> {
  await post(
    `/api/admin/users/${userId}/features`,
    { aiEnabled: true },
    admin,
    "PUT",
  );
}
