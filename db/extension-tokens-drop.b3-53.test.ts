import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { UserId } from "../domain/account.ts";
import {
  createDatabaseMigratedUntil,
  tagBefore,
} from "./testing/migrated-until.ts";
import { insertApprovedUser } from "./testing/test-owner.ts";

// 라-4 B3-53 마이그레이션 drop_extension_tokens (decisions 390행 ②·394행 ①, docs/api-v3.md 10.2).
// 운영에 남은 PC·Safari 확장 코드·토큰 줄이 표와 함께 없어지고, 사용자·동의 기록 등 다른 표는 그대로인지 본다.
// 옛 모양 DB에는 지금 스키마 객체로 넣을 수 없어 SQL로 직접 넣는다.
// (0042 extension_tokens_client의 테스트는 표가 없어져 이 파일로 바꿨다.)

const TIMEOUT = 60_000;
const OWNER = "b3-53-owner" as UserId;

function rowsOf<Row>(result: unknown): Row[] {
  return (result as { rows: Row[] }).rows;
}

describe("마이그레이션 drop_extension_tokens (B3-53)", () => {
  it(
    "PC·Safari 코드·토큰 줄이 표와 함께 없어지고, 사용자와 쿠팡 위험 안내 동의는 그대로다",
    async () => {
      const old = await createDatabaseMigratedUntil(
        tagBefore("_drop_extension_tokens"),
      );
      try {
        await insertApprovedUser(old.db, OWNER);
        await old.db.execute(
          sql`insert into extension_tokens (user_id, kind, client, token_hash, expires_at)
            values (${OWNER}, 'token', 'pc', 'pc-token-hash', now() + interval '90 days'),
                   (${OWNER}, 'pairing', 'pc', 'pc-pairing-hash', now() + interval '10 minutes'),
                   (${OWNER}, 'token', 'safari', 'safari-token-hash', now() + interval '90 days')`,
        );
        await old.db.execute(
          sql`insert into consent_records (user_id, kind, version)
            values (${OWNER}, 'auto_cart', '2026-12-09')`,
        );

        await old.applyAll();

        const table = rowsOf<{ found: boolean }>(
          await old.db.execute(
            sql`select to_regclass('public.extension_tokens') is not null as found`,
          ),
        );
        expect(table).toEqual([{ found: false }]);

        const users = rowsOf<{ id: string }>(
          await old.db.execute(sql`select id from "user" where id = ${OWNER}`),
        );
        expect(users).toEqual([{ id: OWNER }]);

        const consents = rowsOf<{ kind: string; version: string }>(
          await old.db.execute(
            sql`select kind, version from consent_records where user_id = ${OWNER}`,
          ),
        );
        expect(consents).toEqual([
          { kind: "auto_cart", version: "2026-12-09" },
        ]);
      } finally {
        await old.close();
      }
    },
    TIMEOUT,
  );
});
