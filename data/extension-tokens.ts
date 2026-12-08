import "server-only";

/**
 * 쿠팡 확장 로그인 (v3 B3-18, docs/v3-auth-design.md 1.6, docs/api-v3.md 3.2. 묶음 라 B3-49 PC·Safari 구분, 10.2).
 *
 * 1. 앱(승인된 사용자)이 연결 코드를 받는다: 8자리 숫자, 10분, 한 번만. 같은 확장(client)의 앞 코드는 끝난다.
 *    PC 코드는 자동 담기가 켜진 사람만(281행, 부르는 쪽 app/api/extension/pairing-code가 본다). Safari 코드는 승인된 누구나.
 * 2. 확장이 그 코드를 토큰으로 바꾼다: 무작위 32바이트(base64url). 코드 줄은 지운다. 토큰 줄의 client는 코드의 것이다.
 *    Safari는 사용자가 아니라 앱이 1·2를 이어 불러 토큰을 공유 키체인에 둔다(decisions 380행 Q1 A, docs/stack-v2.md E.14.2).
 * 3. 확장은 `Authorization: Bearer <토큰>`으로 장보기 목록·재료별 쿠팡 상품 주소를 부른다.
 *    토큰은 쓸 때마다 끝나는 시각이 지금 + 90일로 밀린다(90일 동안 쓰지 않으면 끝).
 * 끝나는 때: 확장 로그아웃(DELETE, 그 토큰 한 줄 — Safari는 앱 로그아웃 때 앱이 부른다), 계정 삭제(cascade),
 * 임시 비밀번호 발급(data/admin.ts, 모든 줄), 자동 담기 끄기(data/admin.ts, pc 줄만), 90일 미사용.
 *
 * 코드·토큰의 원문은 저장하지 않는다(SHA-256만). 로그에도 남기지 않는다.
 */
import { createHash, randomBytes, randomInt } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { authRateLimits, authUsers, extensionTokens } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import type { ExtensionClient } from "../domain/extension-client.ts";

export const PAIRING_CODE_TTL_MS = 10 * 60 * 1000;
export const EXTENSION_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const PAIRING_CODE_DIGITS = 8;
/** 연결 코드 → 토큰 바꾸기 한도: 같은 IP에서 10분에 10번 (로그인 한도와 같은 크기, B3-16). 맞든 틀리든 센다. */
export const EXTENSION_TOKEN_LIMIT = { windowMs: 10 * 60 * 1000, max: 10 };

function hashOf(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** 8자리 숫자 (앞자리 0 포함). */
export function generatePairingCode(
  random: (max: number) => number = randomInt,
): string {
  let code = "";
  for (let i = 0; i < PAIRING_CODE_DIGITS; i += 1) code += String(random(10));
  return code;
}

/**
 * 연결 코드 만들기. 그 사람의 같은 확장(client)의 앞 코드는 지운다(지금 보이는 코드 하나만 쓸 수 있다).
 * 다른 확장의 코드는 그대로다(PC 코드를 보는 중에 앱이 Safari 코드를 받아도 PC 코드가 살아 있게, 10.2).
 * 다른 사람의 살아 있는 코드와 겹치면(1억 분의 1) 다시 만든다.
 * 누가 받을 수 있는지(승인됨, PC는 자동 담기 켜짐)는 부르는 쪽이 본다.
 */
export async function createPairingCode(
  userId: UserId,
  client: ExtensionClient,
  db: Database = getDb(),
  now: Date = new Date(),
  random: (max: number) => number = randomInt,
): Promise<{ code: string; expiresAt: Date }> {
  const expiresAt = new Date(now.getTime() + PAIRING_CODE_TTL_MS);
  return db.transaction(async (tx) => {
    await tx
      .delete(extensionTokens)
      .where(
        and(
          eq(extensionTokens.userId, userId),
          eq(extensionTokens.kind, "pairing"),
          eq(extensionTokens.client, client),
        ),
      );
    // 끝난 코드는 누구의 것이든 치운다 (같은 해시가 다시 나와도 넣을 수 있게)
    await tx
      .delete(extensionTokens)
      .where(
        and(
          eq(extensionTokens.kind, "pairing"),
          lt(extensionTokens.expiresAt, now),
        ),
      );
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = generatePairingCode(random);
      const inserted = await tx
        .insert(extensionTokens)
        .values({
          userId,
          kind: "pairing",
          client,
          tokenHash: hashOf(code),
          createdAt: now,
          expiresAt,
        })
        .onConflictDoNothing()
        .returning({ id: extensionTokens.id });
      if (inserted.length > 0) return { code, expiresAt };
    }
    throw new Error("연결 코드를 만들지 못했다 (겹침이 계속됨)");
  });
}

export type ExchangePairingCodeResult =
  | { ok: true; token: string; expiresAt: Date }
  | { ok: false; reason: "pairing_code_invalid" };

/**
 * 연결 코드를 확장 토큰으로 바꾼다. 코드가 없음·끝남·이미 씀이면 pairing_code_invalid이고, 어느 쪽인지 말하지 않는다.
 * 코드 줄은 바꾸는 순간 지운다(한 번만). 그 사이 승인된 사용자가 아니게 됐으면 invalid다. PC 코드는 자동 담기가 꺼졌어도 invalid다.
 * 코드의 client와 확장이 보낸 client가 다르면 invalid다(10.2): 앱의 PC 연결 코드를 Safari에 넣어 Safari 안에 PC 토큰이 생기면
 * 위험 안내 동의 없이 자동 담기 값을 받게 된다. 엇갈린 코드도 지운다(한 번만 쓰는 값이라 다시 쓸 길을 남기지 않는다).
 */
export async function exchangePairingCode(
  code: unknown,
  client: ExtensionClient,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<ExchangePairingCodeResult> {
  const invalid = { ok: false, reason: "pairing_code_invalid" } as const;
  if (typeof code !== "string" || !/^\d{8}$/.test(code)) return invalid;
  return db.transaction(async (tx) => {
    const [pairing] = await tx
      .delete(extensionTokens)
      .where(
        and(
          eq(extensionTokens.tokenHash, hashOf(code)),
          eq(extensionTokens.kind, "pairing"),
        ),
      )
      .returning({
        userId: extensionTokens.userId,
        client: extensionTokens.client,
        expiresAt: extensionTokens.expiresAt,
      });
    if (
      pairing === undefined ||
      pairing.expiresAt <= now ||
      pairing.client !== client
    ) {
      return invalid;
    }
    const [user] = await tx
      .select({
        status: authUsers.status,
        autoCartEnabled: authUsers.autoCartEnabled,
      })
      .from(authUsers)
      .where(eq(authUsers.id, pairing.userId));
    if (user?.status !== "approved") return invalid;
    if (client === "pc" && !user.autoCartEnabled) return invalid;
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(now.getTime() + EXTENSION_TOKEN_TTL_MS);
    await tx.insert(extensionTokens).values({
      userId: pairing.userId,
      kind: "token",
      client,
      tokenHash: hashOf(token),
      createdAt: now,
      expiresAt,
    });
    return { ok: true, token, expiresAt };
  });
}

/** 확장 토큰의 주인과 어느 확장 것인지. */
export type ExtensionTokenOwner = { userId: UserId; client: ExtensionClient };

/**
 * 확장 토큰의 주인. 없음·끝남이면 null. 찾으면 마지막 사용 시각을 적고 끝나는 시각을 지금 + 90일로 민다.
 * 그 사람의 상태는 입구(data/access.ts)가 본다.
 */
export async function findExtensionTokenOwner(
  token: string,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<ExtensionTokenOwner | null> {
  const [row] = await db
    .update(extensionTokens)
    .set({
      lastUsedAt: now,
      expiresAt: new Date(now.getTime() + EXTENSION_TOKEN_TTL_MS),
    })
    .where(
      and(
        eq(extensionTokens.tokenHash, hashOf(token)),
        eq(extensionTokens.kind, "token"),
        gt(extensionTokens.expiresAt, now),
      ),
    )
    .returning({
      userId: extensionTokens.userId,
      client: extensionTokens.client,
    });
  if (row === undefined) return null;
  return { userId: row.userId as UserId, client: row.client };
}

/**
 * 확장 로그아웃: 그 토큰 한 줄을 지운다. 지웠으면 true.
 * Safari 토큰은 앱 로그아웃 때 앱이 자기가 둔 토큰으로 부른다(380행 Q1 A) — 그 아이폰의 Safari 토큰만 끝나고
 * 같은 사람의 다른 아이폰 Safari 토큰·PC 토큰은 그대로다(B3-49 5번).
 */
export async function revokeExtensionToken(
  token: string,
  db: Database = getDb(),
): Promise<boolean> {
  const deleted = await db
    .delete(extensionTokens)
    .where(
      and(
        eq(extensionTokens.tokenHash, hashOf(token)),
        eq(extensionTokens.kind, "token"),
      ),
    )
    .returning({ id: extensionTokens.id });
  return deleted.length > 0;
}

/**
 * 연결 코드 → 토큰 요청 한 번을 센다 (같은 IP, 10분에 10번). 로그인 라이브러리의 요청 한도 표(rate_limit)를 같이 쓴다:
 * Vercel 함수 여러 대가 같은 표를 본다. 넘으면 남은 초를 돌려준다.
 */
export async function takeExtensionTokenAttempt(
  ip: string,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<{ ok: true } | { ok: false; retryAfterSeconds: number }> {
  const key = `extension-token:${ip}`;
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(authRateLimits)
      .where(eq(authRateLimits.key, key))
      .for("update");
    const nowMs = now.getTime();
    if (
      row === undefined ||
      nowMs - row.lastRequest >= EXTENSION_TOKEN_LIMIT.windowMs
    ) {
      await tx
        .insert(authRateLimits)
        .values({ id: key, key, count: 1, lastRequest: nowMs })
        .onConflictDoUpdate({
          target: authRateLimits.key,
          set: { count: 1, lastRequest: nowMs },
        });
      return { ok: true };
    }
    if (row.count >= EXTENSION_TOKEN_LIMIT.max) {
      return {
        ok: false,
        retryAfterSeconds: Math.ceil(
          (row.lastRequest + EXTENSION_TOKEN_LIMIT.windowMs - nowMs) / 1000,
        ),
      };
    }
    await tx
      .update(authRateLimits)
      .set({ count: row.count + 1 })
      .where(eq(authRateLimits.key, key));
    return { ok: true };
  });
}
