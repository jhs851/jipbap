import "server-only";

/**
 * 앱용 API의 입구 검사 (B3-02, docs/v3-auth-design.md 1.7·4장·5장).
 *
 * 요청 하나가 누구의 것인지 정한다. 앱용 API(app/api/_shared/run-api.ts의 runApi)가 data 함수보다 먼저 부른다.
 *
 * - 세션 쿠키가 있고 살아 있으면 그 사용자다 (`user`).
 * - 세션이 없거나 망가졌거나 끝났으면 모드로 가른다.
 *   - 전환 전 모드(app_state.multi_user_since가 빔): v2처럼 받는다 (`legacy`). 지금 심바의 TestFlight 빌드(로그인 없음)가
 *     마이그레이션 B 전까지 그대로 쓰이게 한다 (B3-02 4번).
 *   - 전환 뒤 모드: `unauthenticated`로 거절한다.
 *   - app_state 줄이 없으면 전환 뒤로 본다 (닫힌 쪽으로 실패한다).
 * - 이 검사는 세션 표·사용자 표·app_state만 읽는다. 거절할 때 사용자 데이터(식단·레시피·설정 등)에 닿지 않는다.
 *
 * 신청 상태(신청서 전·승인 대기)와 관리자·AI 검사는 B3-03 이후에 이 함수 뒤에 붙는다 (설계 1.7의 순서).
 */
import { eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { appState } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import { getAuth } from "./auth.ts";

const APP_STATE_ID = 1;

/** 요청의 주인. legacy는 전환 전 모드의 세션 없는 요청이고 주인 없는 줄(v2 데이터)을 그대로 쓴다. */
export type ApiAccess = { kind: "legacy" } | { kind: "user"; userId: UserId };

export type ApiAccessResult =
  | { ok: true; access: ApiAccess }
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
async function sessionUserId(headers: Headers): Promise<UserId | null> {
  // 쿠키가 없으면 로그인 라이브러리를 부르지 않는다 (옛 빌드의 요청은 쿠키가 없다).
  if (headers.get("cookie") === null) return null;
  const session = await getAuth().api.getSession({ headers });
  if (session === null) return null;
  return session.user.id as UserId;
}

export async function resolveApiAccess(
  headers: Headers,
): Promise<ApiAccessResult> {
  const userId = await sessionUserId(headers);
  if (userId !== null) return { ok: true, access: { kind: "user", userId } };
  if (await isMultiUserMode(getDb())) {
    return { ok: false, reason: "unauthenticated" };
  }
  return { ok: true, access: { kind: "legacy" } };
}
