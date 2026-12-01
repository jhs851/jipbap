/**
 * 실제 DB(Supabase)에서만 확인할 수 있는 것을 확인한다. `pnpm db:verify`로 실행한다.
 * 먼저 `pnpm db:migrate`가 되어 있어야 한다. 데이터는 바꾸지 않는다(쓰기는 전부 취소한다).
 *
 * 메모리 DB(PGlite) 테스트가 대신해 주지 못하는 것을 본다.
 * 1. 7개 테이블에 RLS가 켜져 있고 정책이 없는지, 접속 계정이 테이블 소유자인지
 * 2. Supabase의 Data API가 쓰는 계정(anon)으로는 테이블의 줄이 보이지 않는지
 * 3. RLS를 켠 상태에서 앱과 같은 연결(트랜잭션 모드 풀러, 연결 1개)로 읽기·쓰기가 되고,
 *    묶음 트랜잭션(BEGIN ~ COMMIT/ROLLBACK)이 기대대로 도는지
 */
import { count, eq, sql } from "drizzle-orm";
import { type AppDatabase, connect } from "./client.ts";
import { describeError, runScript } from "./run-script.ts";
import { authUsers, ingredients } from "./schema.ts";

const TABLE_COUNT = 7;
const PROBE_NAME = "__db_verify_probe__";
/** 시험 줄의 주인 (v3: 재료는 주인이 있어야 한다). 시험 트랜잭션과 함께 취소된다. */
const PROBE_USER = "__db_verify_probe_user__";

async function insertProbeUser(tx: AppDatabase): Promise<string> {
  await tx.insert(authUsers).values({
    id: PROBE_USER,
    name: PROBE_USER,
    email: `${PROBE_USER}@example.invalid`,
  });
  return PROBE_USER;
}

class Rollback extends Error {}

async function countIngredients(db: AppDatabase): Promise<number> {
  const [row] = await db.select({ value: count() }).from(ingredients);
  return row?.value ?? 0;
}

async function verifyRls(db: AppDatabase): Promise<void> {
  const tables = await db.execute<{
    name: string;
    rls: boolean;
    owner: string;
  }>(
    sql`select c.relname as name, c.relrowsecurity as rls, pg_get_userbyid(c.relowner) as owner
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' order by c.relname`,
  );
  const policies = await db.execute<{ count: number }>(
    sql`select count(*)::int as count from pg_policies where schemaname = 'public'`,
  );
  const role = await db.execute<{
    name: string;
    superuser: boolean;
    bypass_rls: boolean;
  }>(
    sql`select current_user as name, rolsuper as superuser, rolbypassrls as bypass_rls
        from pg_roles where rolname = current_user`,
  );

  const withoutRls = tables.rows.filter((table) => !table.rls);
  const me = role.rows[0];
  const notMine = tables.rows.filter((table) => table.owner !== me?.name);
  console.log(
    `  테이블 ${tables.rows.length}개, RLS 켜짐 ${tables.rows.length - withoutRls.length}개, 정책 ${policies.rows[0]?.count}개`,
  );
  console.log(
    `  접속 계정: ${me?.name} (superuser: ${me?.superuser}, RLS 건너뛰기 권한: ${me?.bypass_rls}), 이 계정이 소유한 테이블 ${tables.rows.length - notMine.length}개`,
  );
  if (tables.rows.length !== TABLE_COUNT || withoutRls.length > 0) {
    throw new Error("RLS가 켜지지 않은 테이블이 있거나 테이블 수가 다릅니다.");
  }
}

async function verifyReadWriteInTransaction(db: AppDatabase): Promise<void> {
  const before = await countIngredients(db);

  // 묶음 트랜잭션 1: 넣고, 고치고, 같은 트랜잭션 안에서 읽은 뒤 일부러 취소한다.
  let seenInside: string | undefined;
  try {
    await db.transaction(async (tx) => {
      await tx.insert(ingredients).values({
        userId: await insertProbeUser(tx as AppDatabase),
        name: PROBE_NAME,
        category: "protein",
        unit: "g",
        coupangQuery: "처음 값",
      });
      await tx
        .update(ingredients)
        .set({ coupangQuery: "고친 값" })
        .where(eq(ingredients.name, PROBE_NAME));
      const [row] = await tx
        .select({ coupangQuery: ingredients.coupangQuery })
        .from(ingredients)
        .where(eq(ingredients.name, PROBE_NAME));
      seenInside = row?.coupangQuery;
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
  if (seenInside !== "고친 값") {
    throw new Error(
      "트랜잭션 안에서 방금 쓴 값을 읽지 못했습니다. 질의들이 한 연결에서 돌지 않았을 수 있습니다.",
    );
  }
  const afterRollback = await countIngredients(db);
  if (afterRollback !== before) {
    throw new Error("취소한 트랜잭션의 쓰기가 남아 있습니다.");
  }
  console.log(
    `  트랜잭션 1 (넣기 → 고치기 → 읽기 → 취소): 안에서 읽은 값이 맞고, 취소 뒤 줄 수가 그대로입니다 (${before}줄)`,
  );

  // 묶음 트랜잭션 2: 두 번째 쓰기가 DB 제약에 걸리면 첫 번째 쓰기도 취소되는지 본다.
  let rejected = false;
  try {
    await db.transaction(async (tx) => {
      const probe = {
        userId: await insertProbeUser(tx as AppDatabase),
        name: PROBE_NAME,
        category: "protein",
        unit: "g",
        coupangQuery: PROBE_NAME,
      } as const;
      await tx.insert(ingredients).values(probe);
      await tx.insert(ingredients).values(probe);
    });
  } catch {
    rejected = true;
  }
  const afterFailure = await countIngredients(db);
  if (!rejected || afterFailure !== before) {
    throw new Error(
      "중간에 실패한 트랜잭션이 전부 취소되지 않았습니다. 일부만 저장됐을 수 있습니다.",
    );
  }
  console.log(
    "  트랜잭션 2 (넣기 → 같은 이름 다시 넣기로 실패): 앞의 쓰기까지 전부 취소됐습니다",
  );

  // 트랜잭션이 끝난 뒤 같은 풀로 다시 질의해도 되는지 (연결 반납 뒤의 다음 질의).
  for (let i = 0; i < 3; i++) {
    await countIngredients(db);
  }
  console.log("  트랜잭션 뒤의 질의 3번: 정상");
}

/**
 * Data API를 누가 다시 켰을 때를 흉내 낸다. 줄을 하나 넣은 뒤 anon 계정으로 바꿔 읽어 본다.
 * 권한이 없어 거절되거나(테이블 권한이 없음) 0줄이 보이면(RLS) 닫혀 있는 것이다. 끝나면 취소한다.
 */
async function verifyClosedToAnon(db: AppDatabase): Promise<void> {
  let outcome = "";
  try {
    await db.transaction(async (tx) => {
      await tx.insert(ingredients).values({
        userId: await insertProbeUser(tx as AppDatabase),
        name: PROBE_NAME,
        category: "protein",
        unit: "g",
        coupangQuery: PROBE_NAME,
      });
      await tx.execute(sql`set local role anon`);
      try {
        const [row] = await tx.select({ value: count() }).from(ingredients);
        outcome = `${row?.value ?? 0}줄 보임`;
      } catch (error) {
        outcome = `거절됨: ${describeError(error)}`;
      }
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
  console.log(`  anon 계정으로 ingredients 읽기: ${outcome}`);
  if (outcome !== "0줄 보임" && !outcome.startsWith("거절됨")) {
    throw new Error("anon 계정에 테이블의 줄이 보입니다. RLS를 확인해 주세요.");
  }
}

await runScript("DB 확인", async () => {
  const session = connect("DATABASE_URL_SESSION");
  try {
    console.log("1. RLS 상태 (세션 모드 풀러)");
    await verifyRls(session.db);
    console.log("2. 소유자가 아닌 계정에게 닫혀 있는지 (세션 모드 풀러)");
    await verifyClosedToAnon(session.db);
  } finally {
    await session.close();
  }

  // 앱과 같은 설정이다: 트랜잭션 모드 풀러, 연결 1개.
  const app = connect("DATABASE_URL", { max: 1 });
  try {
    console.log(
      "3. RLS를 켠 상태의 읽기·쓰기와 묶음 트랜잭션 (트랜잭션 모드 풀러)",
    );
    await verifyReadWriteInTransaction(app.db);
  } finally {
    await app.close();
  }
  console.log("[성공] DB 확인: 모두 통과");
});
