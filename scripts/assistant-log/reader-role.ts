/**
 * 읽기 전용 역할 `assistant_log_reader` (api-v3 19.8 내려받기, 19.12 운영 읽기).
 *
 * `pnpm ai-logs:setup`이 관리자 접속으로 한 번 돌린다. 하는 일:
 * 1. 역할을 만들거나(없으면) 비밀번호를 새로 바꾼다. 로그인만 되고 RLS를 건너뛰지 못하며, 접속하면 늘 읽기 전용이다.
 * 2. READER_TABLES(식단 조사와 말로 시키기 기록에 필요한 표)에 SELECT만 준다. 다른 표(계정·세션·동의·몸 정보·몸무게·대화 등)는 읽지 못한다.
 * 3. 그 표마다 이 역할 전용 RLS 정책 `assistant_log_reader_own`을 만든다(다시 돌리면 바꾼다).
 *    주인 칸이 있는 표는 `user_id = '<한 사람 번호>'`, 주인 칸이 없는 자식 표는 부모 표의 주인으로 거른다.
 * 그래서 접속 값 파일이 새어도 그 한 사람의 줄만 읽힌다. 다른 사람 줄은 DB가 막는다.
 *
 * 역할 이름은 B3-79 그대로 둔다(처음엔 기록 두 표만 읽었다). 이름을 바꾸면 SB3-04 7번·README·접속 값 파일 이름이 함께 바뀌어야 한다.
 *
 * 없는 표는 건너뛴다: 운영에 아직 0049(assistant_logs)가 없을 때도 setup이 돈다. 그 표가 들어온 뒤 setup을 한 번 더 돌리면
 * 그 표도 권한·정책을 받는다(api-v3 19.12 "순서").
 *
 * 마이그레이션이 아니다. 운영·개발 DB에만 이 설정으로 만든다(E2E·테스트 DB에는 없다).
 * Supabase의 postgres는 슈퍼유저가 아니라 SUPERUSER 속성을 적으면 거절된다(개발 DB에서 확인). 새 역할은 원래 슈퍼유저가 아니므로
 * 적지 않고, 만든 뒤 그 역할로 접속해 슈퍼유저·RLS 건너뛰기가 아닌지 checkReaderAccess가 본다.
 * 비밀번호와 사람 번호는 글자로 SQL에 넣는다(ALTER ROLE·CREATE POLICY는 매개변수를 받지 않는다). 그래서 둘 다 모양을 먼저 검사한다.
 */

export const READER_ROLE = "assistant_log_reader";
export const READER_POLICY = "assistant_log_reader_own";

type ReaderTable = {
  name: string;
  /** 주인 칸이 없는 자식 표: 이 칸이 가리키는 부모 표 줄의 주인으로 거른다. 없으면 표의 user_id로 거른다. */
  via?: { column: string; parent: string };
};

/**
 * 역할이 읽는 표. 순서는 부모 먼저(정책이 부모를 본다).
 * - 넣지 않은 표와 이유는 api-v3 19.12 "넣지 않은 표"에 있다.
 * - 공용 표(app_state 등 사람별 칸이 없는 표)는 조사에 필요 없어 넣지 않는다. 주인을 정할 수 없는 표를 넣으면 다른 사람 줄을 가릴 수 없다.
 */
export const READER_TABLES: readonly ReaderTable[] = [
  { name: "settings" },
  { name: "ingredients" },
  { name: "recipes" },
  {
    name: "recipe_ingredients",
    via: { column: "recipe_id", parent: "recipes" },
  },
  { name: "weekly_plans" },
  { name: "plan_items", via: { column: "plan_id", parent: "weekly_plans" } },
  { name: "meal_ratings", via: { column: "plan_id", parent: "weekly_plans" } },
  { name: "remembered_meals" },
  { name: "ai_usage" },
  { name: "assistant_logs" },
];

export const READER_TABLE_NAMES: readonly string[] = READER_TABLES.map(
  (table) => table.name,
);

/** pg의 Pool·PoolClient와 PGlite가 함께 맞는 가장 작은 모양. */
export type SqlClient = {
  query: (
    text: string,
    params?: unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

const PASSWORD_PATTERN = /^[A-Za-z0-9_-]{32,}$/;
// better-auth 사용자 번호 모양(영문·숫자·밑줄·빼기). 작은따옴표가 들어갈 수 없다.
const USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function readerTablesFor(present: readonly string[]): ReaderTable[] {
  const tables = READER_TABLES.filter((table) => present.includes(table.name));
  for (const table of tables) {
    if (table.via !== undefined && !present.includes(table.via.parent)) {
      throw new Error(
        `${table.name} 표의 부모 ${table.via.parent} 표가 없습니다. 멈췄습니다.`,
      );
    }
  }
  return tables;
}

/** 그 표에서 한 사람의 줄을 고르는 조건 (정책과 setup의 줄 세기가 함께 쓴다). userId는 모양을 검사한 값이다. */
function ownerCondition(table: ReaderTable, userId: string): string {
  if (table.via === undefined) {
    return `user_id = '${userId}'`;
  }
  return `exists (select 1 from public.${table.via.parent} p where p.id = ${table.name}.${table.via.column} and p.user_id = '${userId}')`;
}

function assertUserId(userId: string): void {
  if (!USER_ID_PATTERN.test(userId)) {
    throw new Error("사용자 번호 모양이 예상과 다릅니다. 멈췄습니다.");
  }
}

/**
 * 역할을 만들거나 고치는 SQL 문들 (순수). 트랜잭션 하나 안에서 차례로 돌린다.
 * present: 이 DB에 있는 표 이름. READER_TABLES 가운데 있는 표에만 권한·정책을 둔다.
 */
export function readerRoleStatements(
  userId: string,
  password: string,
  present: readonly string[] = READER_TABLE_NAMES,
): string[] {
  assertUserId(userId);
  if (!PASSWORD_PATTERN.test(password)) {
    throw new Error("만든 비밀번호 모양이 예상과 다릅니다. 멈췄습니다.");
  }
  const tables = readerTablesFor(present);
  return [
    `do $$ begin
       if not exists (select from pg_roles where rolname = '${READER_ROLE}') then
         create role ${READER_ROLE} login;
       end if;
     end $$`,
    `alter role ${READER_ROLE} with login nocreatedb nocreaterole noinherit nobypassrls password '${password}'`,
    `alter role ${READER_ROLE} set default_transaction_read_only = on`,
    // 다시 돌릴 때 옛 권한·정책을 모두 걷고 새로 준다 (목록에서 빠진 표가 남지 않게)
    `revoke all on all tables in schema public from ${READER_ROLE}`,
    `revoke all on all sequences in schema public from ${READER_ROLE}`,
    `revoke create on schema public from ${READER_ROLE}`,
    `do $$ declare r record; begin
       for r in select tablename from pg_policies where schemaname = 'public' and policyname = '${READER_POLICY}' loop
         execute format('drop policy %I on public.%I', '${READER_POLICY}', r.tablename);
       end loop;
     end $$`,
    `grant usage on schema public to ${READER_ROLE}`,
    ...tables.flatMap((table) => [
      `grant select on public.${table.name} to ${READER_ROLE}`,
      `create policy ${READER_POLICY} on public.${table.name} for select to ${READER_ROLE} using (${ownerCondition(table, userId)})`,
    ]),
  ];
}

/** 이 DB에 있는 READER_TABLES의 표 이름 (READER_TABLES 순서). */
export async function presentReaderTables(
  client: SqlClient,
): Promise<string[]> {
  const { rows } = await client.query(
    "select tablename from pg_catalog.pg_tables where schemaname = 'public' and tablename = any($1)",
    [READER_TABLE_NAMES],
  );
  const found = new Set(rows.map((row) => String(row.tablename)));
  return READER_TABLE_NAMES.filter((name) => found.has(name));
}

/**
 * 그 표들에 이 역할도 받는 다른 정책(PUBLIC 또는 이 역할에 걸린 것)이 있으면 그 이름들.
 * RLS 정책은 하나라도 맞으면 줄이 보이므로(허용 정책은 OR), 그런 정책이 있으면 "한 사람 줄만"이 깨진다.
 */
export async function foreignPolicies(
  client: SqlClient,
  tables: readonly string[],
): Promise<string[]> {
  const { rows } = await client.query(
    `select tablename, policyname from pg_catalog.pg_policies
      where schemaname = 'public' and tablename = any($1) and policyname <> $2
        and ('public' = any(roles) or $3 = any(roles))`,
    [tables, READER_POLICY, READER_ROLE],
  );
  return rows.map(
    (row) => `${String(row.tablename)}.${String(row.policyname)}`,
  );
}

/**
 * 관리자 접속으로 역할을 만들거나 고친다. 하나라도 실패하면 모두 되돌린다.
 * 그 표들에 이 역할도 받는 다른 정책이 있으면 아무것도 바꾸지 않고 멈춘다.
 */
export async function setUpReaderRole(
  client: SqlClient,
  userId: string,
  password: string,
  present: readonly string[] = READER_TABLE_NAMES,
): Promise<void> {
  const statements = readerRoleStatements(userId, password, present);
  const others = await foreignPolicies(client, present);
  if (others.length > 0) {
    throw new Error(
      `읽을 표에 다른 정책이 있어 한 사람 줄만 보이게 할 수 없습니다(${others.join(", ")}). 아무것도 바꾸지 않았습니다. 이 줄을 팀에 알려 주세요.`,
    );
  }
  await client.query("begin");
  try {
    for (const statement of statements) {
      await client.query(statement);
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

/** 관리자 접속에서 표마다 [한 사람의 줄 수, 전체 줄 수]. setup이 역할로 본 줄 수와 맞춰 본다. */
export async function countOwnedRows(
  client: SqlClient,
  userId: string,
  present: readonly string[],
): Promise<Map<string, { owned: number; total: number }>> {
  assertUserId(userId);
  const counts = new Map<string, { owned: number; total: number }>();
  for (const table of readerTablesFor(present)) {
    const [row] = (
      await client.query(
        `select count(*) filter (where ${ownerCondition(table, userId)})::int as owned, count(*)::int as total from public.${table.name}`,
      )
    ).rows;
    counts.set(table.name, {
      owned: Number(row?.owned ?? 0),
      total: Number(row?.total ?? 0),
    });
  }
  return counts;
}

export type ReaderCheck = {
  /** 읽기 전용 역할로 볼 수 있는 표마다의 줄 수 (사람 조건 없이 센 것) */
  visibleRows: Map<string, number>;
  /** SELECT 권한이 있는 public 표 전부. 준 표와 같아야 한다 */
  selectableTables: string[];
  /** SELECT 말고 다른 권한(넣기·고치기·지우기·비우기 등)이 있는 public 표 */
  writableTables: string[];
  /** 몸 정보 표·사용자 표를 실제로 읽어 보았을 때 막혔는가 */
  sensitiveDenied: boolean;
  /** 읽기 전용을 풀고(set transaction read write) 지워 봐도 권한으로 막히는가 */
  writeDenied: boolean;
  /** 읽기 전용을 풀고 표를 만들어 봐도 막히는가 */
  ddlDenied: boolean;
  /** 슈퍼유저도 아니고 RLS를 건너뛰지도 못하는가 */
  restrictedRole: boolean;
};

const PERMISSION_DENIED_CODES = new Set(["42501", "25006"]);

function isPermissionDenied(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string" &&
    PERMISSION_DENIED_CODES.has(error.code)
  );
}

/** 트랜잭션 하나에서 run을 돌리고 늘 되돌린다. 권한 오류로 막히면 true. */
async function deniedInReadWriteTransaction(
  client: SqlClient,
  statement: string,
): Promise<boolean> {
  await client.query("begin");
  try {
    // 역할의 기본 읽기 전용(default_transaction_read_only)은 사용자가 풀 수 있는 기본값일 뿐이다.
    // 그래서 풀고도 권한(GRANT)이 막는지 본다.
    await client.query("set transaction read write");
    await client.query(statement);
    return false;
  } catch (error) {
    if (!isPermissionDenied(error)) {
      throw error;
    }
    return true;
  } finally {
    await client.query("rollback");
  }
}

/** 읽기 전용 역할로 접속한 상태에서, 할 수 있는 것과 못 하는 것을 확인한다. present: setup이 권한을 준 표. */
export async function checkReaderAccess(
  client: SqlClient,
  present: readonly string[] = READER_TABLE_NAMES,
): Promise<ReaderCheck> {
  const visibleRows = new Map<string, number>();
  for (const table of readerTablesFor(present)) {
    const [row] = (
      await client.query(`select count(*)::int as n from public.${table.name}`)
    ).rows;
    visibleRows.set(table.name, Number(row?.n ?? 0));
  }
  const [role] = (
    await client.query(
      "select rolsuper, rolbypassrls from pg_catalog.pg_roles where rolname = current_user",
    )
  ).rows;
  const privileges = (
    await client.query(
      `select tablename,
              has_table_privilege(current_user, format('public.%I', tablename), 'SELECT') as can_select,
              has_table_privilege(current_user, format('public.%I', tablename), 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') as can_write
         from pg_catalog.pg_tables where schemaname = 'public' order by tablename`,
    )
  ).rows;
  let sensitiveDenied = true;
  for (const statement of [
    'select 1 from public."user" limit 1',
    "select 1 from public.body_profiles limit 1",
  ]) {
    try {
      await client.query(statement);
      sensitiveDenied = false;
    } catch (error) {
      // 없는 표(42P01)도 읽히지 않는 것이다
      const missing =
        error instanceof Error && "code" in error && error.code === "42P01";
      if (!isPermissionDenied(error) && !missing) {
        throw error;
      }
    }
  }
  return {
    visibleRows,
    selectableTables: privileges
      .filter((row) => row.can_select === true)
      .map((row) => String(row.tablename)),
    writableTables: privileges
      .filter((row) => row.can_write === true)
      .map((row) => String(row.tablename)),
    sensitiveDenied,
    writeDenied: await deniedInReadWriteTransaction(
      client,
      "delete from public.recipes where false",
    ),
    ddlDenied: await deniedInReadWriteTransaction(
      client,
      "create table public.assistant_log_reader_probe (id integer)",
    ),
    restrictedRole: role?.rolsuper === false && role?.rolbypassrls === false,
  };
}

/** checkReaderAccess 결과와 관리자 쪽 줄 수를 맞춰 보고, 어긋난 것을 사람이 읽을 글로 돌려준다 (순수). 빈 배열이면 통과. */
export function readerCheckProblems(
  check: ReaderCheck,
  present: readonly string[],
  owned: ReadonlyMap<string, { owned: number; total: number }>,
): string[] {
  const problems: string[] = [];
  const expected = [...present].sort();
  const selectable = [...check.selectableTables].sort();
  if (expected.join(",") !== selectable.join(",")) {
    problems.push(
      `읽을 수 있는 표가 정한 것과 다릅니다(읽힘: ${selectable.join(", ") || "없음"})`,
    );
  }
  if (check.writableTables.length > 0) {
    problems.push(
      `읽기 말고 다른 권한이 있는 표가 있습니다(${check.writableTables.join(", ")})`,
    );
  }
  for (const name of present) {
    const visible = check.visibleRows.get(name);
    const mine = owned.get(name)?.owned;
    if (visible !== mine) {
      problems.push(
        `${name} 표에서 보이는 줄(${visible ?? "?"})이 그 계정의 줄(${mine ?? "?"})과 다릅니다`,
      );
    }
  }
  if (!check.sensitiveDenied) {
    problems.push("사용자 표나 몸 정보 표가 읽힙니다");
  }
  if (!check.writeDenied) {
    problems.push("쓰기가 막히지 않습니다");
  }
  if (!check.ddlDenied) {
    problems.push("표 만들기가 막히지 않습니다");
  }
  if (!check.restrictedRole) {
    problems.push("슈퍼유저이거나 RLS를 건너뛸 수 있습니다");
  }
  return problems;
}
