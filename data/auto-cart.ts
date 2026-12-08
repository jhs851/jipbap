import "server-only";

/**
 * 확장 토큰으로 부른 장보기의 자동 담기 상태 (묶음 라 B3-49, docs/api-v3.md 10.3).
 *
 * 요청마다 사용자 표의 auto_cart_enabled를 읽는다(캐시 없음). 그래서 심바가 승인 화면에서 끄면 Safari 확장은 다음 장보기 읽기부터
 * 꺼진 모양이 된다(B3-48 2번, 10.2 끝).
 *
 * 쿠팡 위험 안내 동의(consent_records kind 'auto_cart')는 B3-50이 더한다. 그 전에는 받는 문구 버전(domain/auto-cart-consent.ts)이
 * 비어 있어 유효한 동의가 있을 수 없으므로 표를 읽지 않고 "없음"으로 본다.
 */
import { eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { authUsers } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  autoCartViewOf,
  type ExtensionAutoCartView,
} from "../domain/auto-cart-consent.ts";
import type { ExtensionClient } from "../domain/extension-client.ts";

/**
 * 그 사람에게 지금 유효한 쿠팡 위험 안내 동의가 있는가. B3-50 전에는 받는 버전(AUTO_CART_CONSENT_VERSIONS)이 비어 늘 false다.
 * 받는 버전이 생겼는데 이 함수가 아직 표를 읽지 않아도 동의를 "없음"으로 본다(닫힌 쪽으로 틀린다).
 * B3-50이 consent_records(kind 'auto_cart', 거두지 않음, 버전이 받는 목록 안)를 읽게 바꾼다.
 */
async function hasCurrentAutoCartConsent(_userId: UserId): Promise<boolean> {
  return false;
}

/** 그 사람·그 확장 토큰에 줄 자동 담기 상태. 사용자 줄이 없으면(그 사이 지워짐) 꺼짐으로 본다. */
export async function readExtensionAutoCart(
  userId: UserId,
  client: ExtensionClient,
  db: Database = getDb(),
): Promise<ExtensionAutoCartView> {
  const [user] = await db
    .select({ autoCartEnabled: authUsers.autoCartEnabled })
    .from(authUsers)
    .where(eq(authUsers.id, userId));
  return autoCartViewOf({
    client,
    autoCartEnabled: user?.autoCartEnabled === true,
    hasCurrentConsent:
      client === "safari" ? await hasCurrentAutoCartConsent(userId) : false,
  });
}
