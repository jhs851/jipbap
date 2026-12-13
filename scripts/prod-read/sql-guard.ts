/**
 * `pnpm prod-read`가 받는 SQL 거르기 (순수, api-v3 19.12).
 *
 * 진짜 벽은 DB 역할이다(SELECT 권한만, 심바 줄만 보는 RLS, 읽기 전용 트랜잭션). 이 검사는 그 앞의 한 겹으로,
 * "읽기 말고는 보내지도 않는다"를 지킨다. 그래서 넉넉히 거른다: 애매하면 거절한다.
 *
 * 받는 것: 문 하나, SELECT 또는 WITH … SELECT로 시작. 끝의 세미콜론 하나는 받는다.
 * 거절: 문 여러 개, 다른 문(INSERT·UPDATE·DELETE·DDL·SET·COPY·CALL·DO·트랜잭션 제어 …),
 *   WITH 안의 데이터 바꾸기, SELECT INTO(표를 만든다), FOR UPDATE/SHARE(줄 잠금),
 *   글로 받은 SQL을 실행하거나 설정·잠금·파일·세션을 건드리는 함수(query_to_xml, set_config, pg_advisory_lock, dblink …).
 * 글자 안('…', $$…$$, "…")과 주석 안의 낱말은 보지 않는다. 닫히지 않은 글자·주석은 거절한다.
 */

export type SqlCheck =
  | { ok: true; sql: string }
  | { ok: false; reason: string };

const FORBIDDEN_WORDS = [
  // 데이터·구조 바꾸기 (WITH 안에서도)
  "insert",
  "update",
  "delete",
  "merge",
  "truncate",
  "drop",
  "alter",
  "create",
  "grant",
  "revoke",
  "comment",
  "security",
  "refresh",
  "reindex",
  "cluster",
  "vacuum",
  "analyze",
  "copy",
  "call",
  "do",
  "import",
  "load",
  // SELECT INTO는 표를 만든다
  "into",
  // FOR UPDATE / FOR SHARE / FOR KEY SHARE
  "share",
  "lock",
  // 세션·트랜잭션
  "set",
  "reset",
  "discard",
  "begin",
  "commit",
  "rollback",
  "savepoint",
  "release",
  "abort",
  "prepare",
  "execute",
  "deallocate",
  "listen",
  "unlisten",
  "notify",
  "checkpoint",
];

/** 이름이 이 앞글자로 시작하는 함수는 부르지 못한다 (글로 받은 SQL 실행, 설정·잠금·파일·세션·외부 접속). */
const FORBIDDEN_FUNCTION_PREFIXES = [
  "query_to_xml",
  "cursor_to_xml",
  "table_to_xml",
  "schema_to_xml",
  "database_to_xml",
  "set_config",
  "pg_advisory",
  "pg_try_advisory",
  "pg_terminate_backend",
  "pg_cancel_backend",
  "pg_reload_conf",
  "pg_rotate_logfile",
  "pg_read_",
  "pg_ls_",
  "pg_stat_file",
  "pg_file_",
  "pg_notify",
  "pg_sleep",
  "lo_",
  "dblink",
  "nextval",
  "setval",
  "txid_current",
  "pg_current_xact_id",
  "http",
];

const MAX_SQL_LENGTH = 20_000;

/**
 * 글자('…', E'…', $tag$…$tag$), 따옴표 이름("…"), 주석(-- …, /* … *\/ 겹침 포함)을 공백 하나로 바꾼다.
 * 닫히지 않은 것이 있으면 null.
 */
export function maskLiteralsAndComments(sql: string): string | null {
  let out = "";
  let index = 0;
  while (index < sql.length) {
    const char = sql[index] ?? "";
    const next = sql[index + 1] ?? "";
    if (char === "-" && next === "-") {
      const end = sql.indexOf("\n", index);
      index = end < 0 ? sql.length : end;
      out += " ";
      continue;
    }
    if (char === "/" && next === "*") {
      let depth = 1;
      index += 2;
      while (index < sql.length && depth > 0) {
        if (sql[index] === "/" && sql[index + 1] === "*") {
          depth += 1;
          index += 2;
        } else if (sql[index] === "*" && sql[index + 1] === "/") {
          depth -= 1;
          index += 2;
        } else {
          index += 1;
        }
      }
      if (depth > 0) {
        return null;
      }
      out += " ";
      continue;
    }
    if (char === "'") {
      // E'…'는 \로 따옴표를 감출 수 있다. 바로 앞이 낱말의 일부가 아닌 E일 때만.
      const before = sql[index - 1] ?? "";
      const beforeBefore = sql[index - 2] ?? "";
      const escapes =
        /[eE]/.test(before) && !/[A-Za-z0-9_$]/.test(beforeBefore);
      index += 1;
      let closed = false;
      while (index < sql.length) {
        const c = sql[index];
        if (escapes && c === "\\") {
          index += 2;
          continue;
        }
        if (c === "'") {
          if (sql[index + 1] === "'") {
            index += 2;
            continue;
          }
          index += 1;
          closed = true;
          break;
        }
        index += 1;
      }
      if (!closed) {
        return null;
      }
      out += " ";
      continue;
    }
    if (char === '"') {
      const end = sql.indexOf('"', index + 1);
      if (end < 0) {
        return null;
      }
      // "" 는 이름 안의 따옴표 하나
      let close = end;
      while (sql[close + 1] === '"') {
        const again = sql.indexOf('"', close + 2);
        if (again < 0) {
          return null;
        }
        close = again;
      }
      index = close + 1;
      out += " ";
      continue;
    }
    if (char === "$") {
      const tag = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(index));
      const before = sql[index - 1] ?? "";
      if (tag !== null && !/[A-Za-z0-9_]/.test(before)) {
        const end = sql.indexOf(tag[0], index + tag[0].length);
        if (end < 0) {
          return null;
        }
        index = end + tag[0].length;
        out += " ";
        continue;
      }
    }
    out += char;
    index += 1;
  }
  return out;
}

/** prod-read가 받는 SQL인지 본다. 받으면 끝 세미콜론을 뗀 원문을 돌려준다. */
export function checkReadOnlySql(input: string): SqlCheck {
  const sql = input.trim();
  if (sql === "") {
    return { ok: false, reason: "SQL이 비어 있습니다." };
  }
  if (sql.length > MAX_SQL_LENGTH) {
    return {
      ok: false,
      reason: `SQL이 너무 깁니다(${MAX_SQL_LENGTH}자까지).`,
    };
  }
  const masked = maskLiteralsAndComments(sql);
  if (masked === null) {
    return {
      ok: false,
      reason: "닫히지 않은 따옴표나 주석이 있습니다.",
    };
  }
  const body = masked.trimEnd().replace(/;$/, "");
  if (body.includes(";")) {
    return {
      ok: false,
      reason: "문은 하나만 받습니다(세미콜론으로 나눈 여러 문은 거절).",
    };
  }
  const words = body.toLowerCase().match(/[a-z_][a-z0-9_$]*/g) ?? [];
  const first = words[0];
  if (first !== "select" && first !== "with") {
    return {
      ok: false,
      reason: "SELECT(또는 WITH … SELECT)만 받습니다.",
    };
  }
  const forbidden = words.find((word) => FORBIDDEN_WORDS.includes(word));
  if (forbidden !== undefined) {
    return {
      ok: false,
      reason: `읽기 말고 다른 일을 할 수 있는 낱말이 있어 거절합니다: ${forbidden.toUpperCase()}.`,
    };
  }
  const forbiddenFunction = words.find((word) =>
    FORBIDDEN_FUNCTION_PREFIXES.some((prefix) => word.startsWith(prefix)),
  );
  if (forbiddenFunction !== undefined) {
    return {
      ok: false,
      reason: `부를 수 없는 함수입니다: ${forbiddenFunction}.`,
    };
  }
  // 원문에서도 끝 세미콜론 하나를 뗀다 (확장 프로토콜은 문 하나만 받는다)
  return { ok: true, sql: sql.replace(/;\s*$/, "").trimEnd() };
}
