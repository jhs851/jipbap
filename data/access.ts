import "server-only";

/**
 * 앱용 API의 입구 검사 (B3-02·B3-03, docs/v3-auth-design.md 1.7·4장·5장).
 *
 * 요청 하나가 누구의 것인지, 그 사람이 이 주소를 쓸 수 있는지 정한다. app/api/_shared/run-api.ts가 일보다 먼저 부른다.
 *
 * 1. 세션: 쿠키가 있고 살아 있으면 그 사용자다. 없거나 망가졌거나 끝났으면 늘 `unauthenticated`다.
 *    마이그레이션 B 뒤 코드(v3/after-b, B3-09)라 전환 전 모드의 legacy 길(세션 없는 요청을 v2처럼 받음)은 없앴다.
 *    app_state를 읽지 않는다. 주인 없는 요청이 사용자 데이터에 닿을 길이 코드에 없다.
 * 2. 비밀번호 바꾸기 (B3-19, 설계 1.7의 2번): 임시 비밀번호로 들어와 아직 새 비밀번호를 안 정했으면 `password_change_required`.
 *    예외는 내 상태(`GET /api/me`)와 라이브러리의 비밀번호 바꾸기(`/api/auth/change-password`, 이 입구를 거치지 않음)뿐이다.
 * 3. 상태 (승인된 사용자의 주소, B3-03 3번): 신청서 전이면 `application_incomplete`, 승인 대기면 `pending_approval`.
 *
 * 4. 관리자 (관리자 주소, B3-12): 3까지 통과한 뒤 `user.role`이 admin이 아니면 `not_admin`.
 *    역할은 세션의 사용자 값이 아니라 user 표에서 읽는다(admin 플러그인을 켜지 않아 세션 값에 role이 없다).
 *
 * 5. AI (AI를 부르는 주소, B3-13): 3까지 통과한 뒤 `user.ai_enabled`가 아니면 `ai_disabled`,
 *    지금 유효한 AI 동의가 없으면 `ai_consent_required` (data/ai-consent.ts). v2의 AI 잠금 코드는 보지 않는다.
 *
 * 이 검사는 세션 표·사용자 표(AI 주소는 동의 표도)만 읽는다. 거절할 때 사용자 데이터(식단·레시피·설정 등)에 닿지 않는다.
 */
import { eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import { authUsers } from "../db/schema.ts";
import type { AccountStatus, UserId } from "../domain/account.ts";
import type { ExtensionClient } from "../domain/extension-client.ts";
import { hasCurrentAiConsent } from "./ai-consent.ts";
import { getAuth } from "./auth.ts";
import { findExtensionTokenOwner } from "./extension-tokens.ts";

/** 세션만 보는 주소(내 상태, 신청서)가 받는 사용자. 상태는 아무것이나다. */
export type SessionUser = {
  userId: UserId;
  status: AccountStatus;
  /** 임시 비밀번호로 들어와 아직 바꾸지 않음 (B3-19). 신청서 주소는 이때 거절한다. */
  mustChangePassword: boolean;
};

export type AccessRejectionReason =
  | "unauthenticated"
  | "password_change_required"
  | "application_incomplete"
  | "pending_approval";

export type AiAccessResult =
  | { ok: true; userId: UserId }
  | {
      ok: false;
      reason: AccessRejectionReason | "ai_disabled" | "ai_consent_required";
    };

export type AdminAccessResult =
  | { ok: true; userId: UserId }
  | { ok: false; reason: AccessRejectionReason | "not_admin" };

export type ApiAccessResult =
  | { ok: true; userId: UserId }
  | { ok: false; reason: AccessRejectionReason };

/**
 * 확장도 쓰는 주소의 입구 결과. caller는 부른 쪽: 앱(세션 쿠키)이면 "app", 확장 토큰이면 그 토큰의 확장(pc·safari).
 * 장보기는 caller로 자동 담기 값을 뺄지 정한다(묶음 라 B3-49, docs/api-v3.md 10.3).
 */
export type ExtensionAccessResult =
  | { ok: true; userId: UserId; caller: "app" | ExtensionClient }
  | { ok: false; reason: AccessRejectionReason };

export type SessionUserResult =
  | { ok: true; user: SessionUser }
  | { ok: false; reason: "unauthenticated" };

/**
 * 요청 머리글의 세션 쿠키로 사용자를 찾는다. 쿠키가 없거나, 서명이 틀리거나(망가짐·다른 서버의 값),
 * 끝났거나(로그아웃·90일), 사용자가 지워졌으면 null이다.
 */
async function sessionUser(headers: Headers): Promise<SessionUser | null> {
  // 쿠키가 없으면 로그인 라이브러리를 부르지 않는다 (옛 빌드의 요청은 쿠키가 없다).
  if (headers.get("cookie") === null) return null;
  const session = await getAuth().api.getSession({ headers });
  if (session === null) return null;
  return {
    userId: session.user.id as UserId,
    status: session.user.status as AccountStatus,
    mustChangePassword: session.user.mustChangePassword === true,
  };
}

/** 승인된 사용자의 데이터를 다루는 주소 (식단·장보기·레시피·설정·평가·AI). */
export async function resolveApiAccess(
  headers: Headers,
): Promise<ApiAccessResult> {
  const user = await sessionUser(headers);
  if (user === null) return { ok: false, reason: "unauthenticated" };
  if (user.mustChangePassword) {
    return { ok: false, reason: "password_change_required" };
  }
  if (user.status === "incomplete") {
    return { ok: false, reason: "application_incomplete" };
  }
  if (user.status === "pending") {
    return { ok: false, reason: "pending_approval" };
  }
  return { ok: true, userId: user.userId };
}

/** `Authorization: Bearer <값>`의 값. 없거나 모양이 다르면 null. */
export function bearerTokenOf(headers: Headers): string | null {
  const match = /^Bearer ([A-Za-z0-9_-]{16,128})$/.exec(
    headers.get("authorization") ?? "",
  );
  return match?.[1] ?? null;
}

/**
 * 쿠팡 확장도 쓰는 주소 (장보기 목록, 재료별 쿠팡 상품, B3-18, 설계 1.6). 확장 토큰(`Authorization: Bearer`)이 있으면 그것만 보고
 * (확장의 서비스 워커가 쿠키를 함께 실어도 토큰이 이긴다), 없으면 앱과 같다(resolveApiAccess). 토큰이 없음·끝남이면 unauthenticated.
 * 토큰 주인도 승인된 사용자여야 한다(그 밖의 상태는 앱과 같은 거절). 비밀번호 바꾸기 상태면 토큰이 이미 지워져 있다(임시 비밀번호 발급).
 * 다른 주소는 확장 토큰을 받지 않는다(세션 쿠키만).
 */
export async function resolveExtensionAccess(
  headers: Headers,
): Promise<ExtensionAccessResult> {
  const token = bearerTokenOf(headers);
  if (token === null) {
    const access = await resolveApiAccess(headers);
    return access.ok ? { ...access, caller: "app" } : access;
  }
  const owner = await findExtensionTokenOwner(token);
  if (owner === null) return { ok: false, reason: "unauthenticated" };
  const { userId, client } = owner;
  const [user] = await getDb()
    .select({
      status: authUsers.status,
      mustChangePassword: authUsers.mustChangePassword,
    })
    .from(authUsers)
    .where(eq(authUsers.id, userId));
  if (user === undefined) return { ok: false, reason: "unauthenticated" };
  if (user.mustChangePassword) {
    return { ok: false, reason: "password_change_required" };
  }
  if (user.status === "incomplete") {
    return { ok: false, reason: "application_incomplete" };
  }
  if (user.status === "pending") {
    return { ok: false, reason: "pending_approval" };
  }
  return { ok: true, userId, caller: client };
}

/** 관리자 주소 (승인 화면, `/api/admin/*`). 승인된 사용자 검사(비밀번호 바꾸기 포함) 뒤에 역할을 본다 (설계 1.7의 5번). */
export async function resolveAdminAccess(
  headers: Headers,
): Promise<AdminAccessResult> {
  const access = await resolveApiAccess(headers);
  if (!access.ok) return access;
  if (!(await isAdmin(access.userId))) {
    return { ok: false, reason: "not_admin" };
  }
  return access;
}

/**
 * AI를 부르는 주소 (대화 입력·할 일 적용, 설계 1.7의 6번). 승인된 사용자 검사 뒤 AI 켜짐, 그다음 동의를 본다.
 * 심바가 AI를 끄면 그 사람의 다음 요청부터 ai_disabled다(세션 쿠키 캐시를 끄고 요청마다 user 줄을 읽는다).
 */
export async function resolveAiAccess(
  headers: Headers,
): Promise<AiAccessResult> {
  const access = await resolveApiAccess(headers);
  if (!access.ok) return access;
  const [user] = await getDb()
    .select({ aiEnabled: authUsers.aiEnabled })
    .from(authUsers)
    .where(eq(authUsers.id, access.userId));
  if (user?.aiEnabled !== true) return { ok: false, reason: "ai_disabled" };
  if (!(await hasCurrentAiConsent(access.userId))) {
    return { ok: false, reason: "ai_consent_required" };
  }
  return access;
}

/** user.role이 admin인가. 줄이 없으면(그 사이 지워짐) false. */
export async function isAdmin(userId: UserId): Promise<boolean> {
  const [user] = await getDb()
    .select({ role: authUsers.role })
    .from(authUsers)
    .where(eq(authUsers.id, userId));
  return user?.role === "admin";
}

/** 세션만 보는 주소 (내 상태, 신청서). 세션이 있어야 한다. 상태는 아무것이나다. */
export async function resolveSessionUser(
  headers: Headers,
): Promise<SessionUserResult> {
  const user = await sessionUser(headers);
  if (user === null) return { ok: false, reason: "unauthenticated" };
  return { ok: true, user };
}
