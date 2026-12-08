import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { UserId } from "../domain/account.ts";
import { expectRejectedBy } from "./testing/expect-rejected.ts";
import {
  createDatabaseMigratedUntil,
  tagBefore,
} from "./testing/migrated-until.ts";
import { insertApprovedUser } from "./testing/test-owner.ts";

// 묶음 라 B3-49 마이그레이션 extension_tokens_client (docs/api-v3.md 10.2·10.5).
// 운영의 기존 줄(모두 PC 확장 것)이 pc로 채워져 지금 연결된 PC 확장이 끊기지 않는지,
// 그 뒤로는 default가 없어 client를 빼고 넣으면 DB가 거절하는지 본다.
// 옛 모양 DB에는 지금 스키마 객체로 넣을 수 없어 SQL로 직접 넣는다.

const TIMEOUT = 60_000;
const OWNER = "b3-49-owner" as UserId;

function rowsOf<Row>(result: unknown): Row[] {
  return (result as { rows: Row[] }).rows;
}

describe("마이그레이션 extension_tokens_client (B3-49)", () => {
  it(
    "기존 코드·토큰 줄은 pc가 되고, 그 뒤로는 client를 꼭 넣어야 하며 pc·safari만 받는다",
    async () => {
      const old = await createDatabaseMigratedUntil(
        tagBefore("_extension_tokens_client"),
      );
      try {
        await insertApprovedUser(old.db, OWNER);
        await old.db.execute(
          sql`insert into extension_tokens (user_id, kind, token_hash, expires_at)
            values (${OWNER}, 'token', 'old-token-hash', now() + interval '90 days'),
                   (${OWNER}, 'pairing', 'old-pairing-hash', now() + interval '10 minutes')`,
        );

        await old.applyAll();

        const rows = rowsOf<{ token_hash: string; client: string }>(
          await old.db.execute(
            sql`select token_hash, client from extension_tokens order by token_hash`,
          ),
        );
        expect(rows).toEqual([
          { token_hash: "old-pairing-hash", client: "pc" },
          { token_hash: "old-token-hash", client: "pc" },
        ]);

        const defaults = rowsOf<{ column_default: string | null }>(
          await old.db.execute(
            sql`select column_default from information_schema.columns
              where table_name = 'extension_tokens' and column_name = 'client'`,
          ),
        );
        expect(defaults).toEqual([{ column_default: null }]);

        await expect(
          old.db.execute(
            sql`insert into extension_tokens (user_id, kind, token_hash, expires_at)
              values (${OWNER}, 'token', 'no-client', now())`,
          ),
        ).rejects.toThrow();
        await expectRejectedBy(
          old.db.execute(
            sql`insert into extension_tokens (user_id, kind, client, token_hash, expires_at)
              values (${OWNER}, 'token', 'chrome', 'bad-client', now())`,
          ),
          "extension_tokens_client_check",
        );
        await old.db.execute(
          sql`insert into extension_tokens (user_id, kind, client, token_hash, expires_at)
            values (${OWNER}, 'token', 'safari', 'safari-token', now())`,
        );
      } finally {
        await old.close();
      }
    },
    TIMEOUT,
  );
});
