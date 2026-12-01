import "server-only";

/**
 * 앱용 API의 입구 검사 (B3-02·B3-03, docs/v3-auth-design.md 1.7·4장·5장).
 *
 * 요청 하나가 누구의 것인지, 그 사람이 이 주소를 쓸 수 있는지 정한다. app/api/_shared/run-api.ts가 일보다 먼저 부른다.
 *
 * 1. 세션: 쿠키가 있고 살아 있으면 그 사용자다. 없거나 망가졌거나 끝났으면 모드로 가른다.
 *    - 전환 전 모드(app_state.multi_user_since가 빔): v2처럼 받는다 (`legacy`). 지금 심바의 TestFlight 빌드(로그인 없음)가
 *      마이그레이션 B 전까지 그대로 쓰이게 한다 (B3-02 4번). 세션만 받는 주소(내 상태 등)는 이 경우에도 거절한다.
 *    - 전환 뒤 모드: `unauthenticated`. app_state 줄이 없으면 전환 뒤로 본다 (닫힌 쪽으로 실패한다).
 * 2. 상태 (승인된 사용자의 주소, B3-03 3번): 신청서 전이면 `application_incomplete`, 승인 대기면 `pending_approval`.
 *    전환 전 모드에서도 같다 (세션이 있는 사람은 새 빌드 사용자다).
 *
 * 이 검사는 세션 표·사용자 표·app_state만 읽는다. 거절할 때 사용자 데이터(식단·레시피·설정 등)에 닿지 않는다.
 * 비밀번호 바꾸기·관리자·AI 검사는 뒤 티켓(B3-12·13·19)이 설계 1.7의 순서대로 더한다.
 */
import { eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { appState } from "../db/schema.ts";
import type { AccountStatus, UserId } from "../domain/account.ts";
import { getAuth } from "./auth.ts";

const APP_STATE_ID = 1;

/** 요청의 주인. legacy는 전환 전 모드의 세션 없는 요청이고 주인 없는 줄(v2 데이터)을 그대로 쓴다. */
export type ApiAccess = { kind: "legacy" } | { kind: "user"; userId: UserId };

/** 세션만 보는 주소(내 상태, 신청서)가 받는 사용자. 상태는 아무것이나다. */
export type SessionUser = { userId: UserId; status: AccountStatus };

export type AccessRejectionReason =
  | "unauthenticated"
  | "application_incomplete"
  | "pending_approval";

export type ApiAccessResult =
  | { ok: true; access: ApiAccess }
  | { ok: false; reason: AccessRejectionReason };

export type SessionUserResult =
  | { ok: true; user: SessionUser }
  | { ok: false; reason: "unauthenticated" };

/** 마이그레이션 B가 끝났는가 (전환 뒤 모드). 줄이 없으면 전환 뒤로 본다. */
export async function isMultiUserMode(db: Database): Promise<boolean> {
  const [row] = await db
    .select({ since: appState.multiUserSince })
    .from(appState)
    .where(eq(appState.id, APP_STATE_ID));
  return row === undefined || row.since !== null;
}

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
  };
}

/** 승인된 사용자의 데이터를 다루는 주소 (식단·장보기·레시피·설정·평가·AI). */
export async function resolveApiAccess(
  headers: Headers,
): Promise<ApiAccessResult> {
  const user = await sessionUser(headers);
  if (user === null) {
    if (await isMultiUserMode(getDb())) {
      return { ok: false, reason: "unauthenticated" };
    }
    return { ok: true, access: { kind: "legacy" } };
  }
  if (user.status === "incomplete") {
    return { ok: false, reason: "application_incomplete" };
  }
  if (user.status === "pending") {
    return { ok: false, reason: "pending_approval" };
  }
  return { ok: true, access: { kind: "user", userId: user.userId } };
}

/** 세션만 보는 주소 (내 상태, 신청서). 모드와 상관없이 세션이 있어야 한다. */
export async function resolveSessionUser(
  headers: Headers,
): Promise<SessionUserResult> {
  const user = await sessionUser(headers);
  if (user === null) return { ok: false, reason: "unauthenticated" };
  return { ok: true, user };
}
