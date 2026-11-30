/**
 * 마이그레이션 SQL에서 데이터를 지우거나 바꿀 수 있는 문장을 찾는다 (docs/ops-automation-design.md 4.1).
 * 2026-12-01 심바 결정으로 **멈추지 않고 경고만** 한다. 백업이 성공하면 이런 문장도 자동으로 적용된다.
 * 경고는 GitHub 실행 화면에 남아, 나중에 "언제 무엇이 지워졌나"를 찾을 때 쓴다.
 *
 * 순수 함수다. SQL을 파싱하지 않고 문장 단위로 패턴을 본다. 놓치는 것보다 더 많이 잡는 쪽을 택했다.
 */

export type DestructiveFinding = {
  /** 무엇에 걸렸나 (사람이 읽는 이름) */
  kind: string;
  /** 그 문장 (앞 160자) */
  statement: string;
};

const RULES: readonly { kind: string; test: (statement: string) => boolean }[] =
  [
    { kind: "DROP TABLE", test: (s) => /\bdrop\s+table\b/i.test(s) },
    { kind: "DROP COLUMN", test: (s) => /\bdrop\s+column\b/i.test(s) },
    { kind: "DROP SCHEMA", test: (s) => /\bdrop\s+schema\b/i.test(s) },
    { kind: "DROP TYPE", test: (s) => /\bdrop\s+type\b/i.test(s) },
    { kind: "TRUNCATE", test: (s) => /^\s*truncate\b/i.test(s) },
    { kind: "DELETE FROM", test: (s) => /^\s*delete\s+from\b/i.test(s) },
    {
      kind: "열 타입 변경",
      test: (s) => /\balter\s+column\b[\s\S]*\b(set\s+data\s+)?type\b/i.test(s),
    },
    {
      kind: "SET NOT NULL",
      test: (s) => /\balter\s+column\b[\s\S]*\bset\s+not\s+null\b/i.test(s),
    },
    { kind: "RENAME", test: (s) => /\brename\b/i.test(s) },
    {
      kind: "WHERE 없는 UPDATE",
      test: (s) => /^\s*update\b/i.test(s) && !/\bwhere\b/i.test(s),
    },
  ];

/** `--` 한 줄 주석과 블록 주석을 지운다. 문자열 안의 `--`까지 지울 수 있지만, 잡는 쪽으로 틀리므로 괜찮다. */
function stripComments(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " ");
}

/** drizzle 마이그레이션 파일은 `--> statement-breakpoint`로 문장을 나눈다. 그 표시가 없어도 `;`로 한 번 더 나눈다. */
export function splitStatements(sql: string): string[] {
  return sql
    .split("--> statement-breakpoint")
    .flatMap((part) => stripComments(part).split(";"))
    .map((statement) => statement.trim())
    .filter((statement) => statement !== "");
}

export function findDestructiveStatements(sql: string): DestructiveFinding[] {
  const findings: DestructiveFinding[] = [];
  for (const statement of splitStatements(sql)) {
    for (const rule of RULES) {
      if (rule.test(statement)) {
        findings.push({
          kind: rule.kind,
          statement: statement.replace(/\s+/g, " ").slice(0, 160),
        });
      }
    }
  }
  return findings;
}
