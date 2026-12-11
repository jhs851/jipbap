/**
 * 내려받기용 읽기 전용 역할 `assistant_log_reader` (api-v3 19.8, B3-79).
 *
 * `pnpm ai-logs:setup`이 관리자 접속으로 한 번 돌린다. 하는 일:
 * 1. 역할을 만들거나(없으면) 비밀번호를 새로 바꾼다. 로그인만 되고 RLS를 건너뛰지 못하며, 접속하면 늘 읽기 전용이다.
 * 2. `assistant_logs`·`ai_usage` 두 표에 SELECT만 준다. 다른 표는 읽지 못한다.
 * 3. 두 표에 이 역할 전용 RLS 정책 `user_id = '<한 사람 번호>'`를 만든다(다시 돌리면 바꾼다).
 * 그래서 접속 값 파일이 새어도 그 한 사람의 기록과 사용량만 읽힌다. 다른 사람 줄은 DB가 막는다.
 *
 * 마이그레이션이 아니다. 운영·개발 DB에만 이 설정으로 만든다(E2E·테스트 DB에는 없다).
 * Supabase의 postgres는 슈퍼유저가 아니라 SUPERUSER 속성을 적으면 거절된다(개발 DB에서 확인). 새 역할은 원래 슈퍼유저가 아니므로
 * 적지 않고, 만든 뒤 그 역할로 접속해 슈퍼유저·RLS 건너뛰기가 아닌지 checkReaderAccess가 본다.
 * 비밀번호와 사람 번호는 글자로 SQL에 넣는다(ALTER ROLE은 매개변수를 받지 않는다). 그래서 둘 다 모양을 먼저 검사한다.
 */

export const READER_ROLE = "assistant_log_reader";
export const READER_POLICY = "assistant_log_reader_own";
export const READER_TABLES = ["assistant_logs", "ai_usage"] as const;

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

/** 역할을 만들거나 고치는 SQL 문들 (순수). 트랜잭션 하나 안에서 차례로 돌린다. */
export function readerRoleStatements(
  userId: string,
  password: string,
): string[] {
  if (!USER_ID_PATTERN.test(userId)) {
    throw new Error("사용자 번호 모양이 예상과 다릅니다. 멈췄습니다.");
  }
  if (!PASSWORD_PATTERN.test(password)) {
    throw new Error("만든 비밀번호 모양이 예상과 다릅니다. 멈췄습니다.");
  }
  return [
    `do $$ begin
       if not exists (select from pg_roles where rolname = '${READER_ROLE}') then
         create role ${READER_ROLE} login;
       end if;
     end $$`,
    `alter role ${READER_ROLE} with login nocreatedb nocreaterole noinherit nobypassrls password '${password}'`,
    `alter role ${READER_ROLE} set default_transaction_read_only = on`,
    `revoke all on all tables in schema public from ${READER_ROLE}`,
    `grant usage on schema public to ${READER_ROLE}`,
    ...READER_TABLES.flatMap((table) => [
      `grant select on public.${table} to ${READER_ROLE}`,
      `drop policy if exists ${READER_POLICY} on public.${table}`,
      `create policy ${READER_POLICY} on public.${table} for select to ${READER_ROLE} using (user_id = '${userId}')`,
    ]),
  ];
}

/** 관리자 접속으로 역할을 만들거나 고친다. 하나라도 실패하면 모두 되돌린다. */
export async function setUpReaderRole(
  client: SqlClient,
  userId: string,
  password: string,
): Promise<void> {
  const statements = readerRoleStatements(userId, password);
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

export type ReaderCheck = {
  /** 읽기 전용 역할로 볼 수 있는 기록 줄 수 */
  visibleLogs: number;
  /** 다른 표(사용자 표)를 읽지 못하는가 */
  otherTablesDenied: boolean;
  /** 쓰기를 못 하는가 */
  writeDenied: boolean;
  /** 슈퍼유저도 아니고 RLS를 건너뛰지도 못하는가 */
  restrictedRole: boolean;
};

function isPermissionDenied(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    (error.code === "42501" || error.code === "25006")
  );
}

/** 읽기 전용 역할로 접속한 상태에서, 할 수 있는 것과 못 하는 것을 확인한다. */
export async function checkReaderAccess(
  client: SqlClient,
): Promise<ReaderCheck> {
  const [row] = (
    await client.query("select count(*)::int as n from public.assistant_logs")
  ).rows;
  const [role] = (
    await client.query(
      "select rolsuper, rolbypassrls from pg_catalog.pg_roles where rolname = current_user",
    )
  ).rows;
  let otherTablesDenied = false;
  try {
    await client.query('select 1 from public."user" limit 1');
  } catch (error) {
    if (!isPermissionDenied(error)) {
      throw error;
    }
    otherTablesDenied = true;
  }
  let writeDenied = false;
  try {
    await client.query("delete from public.assistant_logs where false");
  } catch (error) {
    if (!isPermissionDenied(error)) {
      throw error;
    }
    writeDenied = true;
  }
  return {
    visibleLogs: Number(row?.n ?? 0),
    otherTablesDenied,
    writeDenied,
    restrictedRole: role?.rolsuper === false && role?.rolbypassrls === false,
  };
}
