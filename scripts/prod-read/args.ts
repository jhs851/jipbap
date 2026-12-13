/**
 * `pnpm prod-read`의 명령 줄 읽기 (순수, api-v3 19.12).
 *
 *   pnpm prod-read -- "select …"            운영(심바 계정 줄만), 표로 찍기
 *   pnpm prod-read -- --json "select …"     JSON으로 찍기
 *   pnpm prod-read -- --dev "select …"      개발 DB 시험 (~/.jipbap/assistant-log-reader.dev.env)
 *
 * 접속 값은 명령 줄로 받지 않는다(접속 값 파일에서만, scripts/assistant-log/local-files.ts).
 */

export const PROD_READ_USAGE =
  '쓰는 법: pnpm prod-read -- "select …"  (JSON으로 찍으려면 --json, 개발 DB 시험은 --dev. SELECT 문 하나만 받습니다)';

export type ProdReadArgs = {
  target: "production" | "development";
  format: "table" | "json";
  sql: string;
};

export class ProdReadUsageError extends Error {
  override name = "ProdReadUsageError";
}

export function parseProdReadArgs(argv: readonly string[]): ProdReadArgs {
  const flags = new Set<string>();
  const positional: string[] = [];
  for (const arg of argv) {
    // pnpm이 넘기는 구분자
    if (arg === "--") {
      continue;
    }
    if (arg === "--dev" || arg === "--json") {
      if (flags.has(arg)) {
        throw new ProdReadUsageError(
          `같은 입력을 두 번 넣었습니다: ${arg}\n${PROD_READ_USAGE}`,
        );
      }
      flags.add(arg);
      continue;
    }
    if (arg.startsWith("--")) {
      throw new ProdReadUsageError(
        `알 수 없는 입력입니다: ${arg}\n${PROD_READ_USAGE}`,
      );
    }
    positional.push(arg);
  }
  if (positional.length !== 1) {
    throw new ProdReadUsageError(
      `SQL 하나를 따옴표로 묶어 넣어 주세요.\n${PROD_READ_USAGE}`,
    );
  }
  return {
    target: flags.has("--dev") ? "development" : "production",
    format: flags.has("--json") ? "json" : "table",
    sql: positional[0] ?? "",
  };
}
