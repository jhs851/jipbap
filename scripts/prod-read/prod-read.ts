/**
 * `pnpm prod-read -- "select …"` — 운영 DB의 심바 계정 데이터를 읽기만 하는 명령 (api-v3 19.12, 심바 결정 2026-12-13).
 *
 * - 에이전트(팀)가 식단 조사에 쓴다. 접속 값은 `~/.jipbap/assistant-log-reader.env`에서만 읽는다(`pnpm ai-logs:setup`이 만듦).
 *   그 역할은 SELECT만 되고 RLS로 심바 계정의 줄만 본다. 쓰기 길은 없다.
 * - SELECT(또는 WITH … SELECT) 문 하나만 받는다. 그 밖은 DB에 보내기 전에 거절한다(sql-guard.ts).
 * - 읽기 전용 트랜잭션에서 돌리고 되돌린다. 결과를 표(기본) 또는 JSON(--json)으로 찍는다.
 * - 운영 주소·비밀번호는 찍지 않는다. 오류 글에 섞여도 가린다(redact.ts).
 * - 개발 DB 시험: `--dev`면 `~/.jipbap/assistant-log-reader.dev.env`를 쓴다.
 */
import { Client, type QueryArrayConfig, TypeOverrides } from "pg";
import { describeError } from "../../db/run-script.ts";
import { readTlsOptions } from "../../db/tls.ts";
import { readReaderConfig } from "../assistant-log/local-files.ts";
import { ProdReadUsageError, parseProdReadArgs } from "./args.ts";
import { formatJson, formatTable } from "./format.ts";
import { redactConnection } from "./redact.ts";
import { runReadOnlyQuery } from "./run-query.ts";

const CONNECT_TIMEOUT_MS = 10_000;
// 날짜·시각은 DB가 준 글자 그대로 받는다 (이 컴퓨터 시간대의 Date로 바뀌지 않게). date, timestamp, timestamptz와 그 배열.
// 숫자(numeric·bigint)는 pg가 원래 글자로 준다. json·jsonb는 pg가 푼다.
const DATE_TIME_OIDS = [1082, 1114, 1184, 1182, 1115, 1185];

function rawDateTypes(): TypeOverrides {
  const types = new TypeOverrides();
  for (const oid of DATE_TIME_OIDS) {
    types.setTypeParser(oid, (value: string) => value);
  }
  return types;
}

async function main(): Promise<void> {
  const args = parseProdReadArgs(process.argv.slice(2));
  const config = readReaderConfig(args.target);
  const client = new Client({
    connectionString: config.url,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    ssl: readTlsOptions(),
    types: rawDateTypes(),
  });
  try {
    try {
      await client.connect();
      const result = await runReadOnlyQuery(
        {
          query: (text, params) => client.query(text, params),
          runSingle: async (sql) => {
            // queryMode "extended": 문 하나만 받는 길 (pg 8.x, 타입 정의에는 없는 칸)
            const config: QueryArrayConfig & { queryMode: "extended" } = {
              text: sql,
              queryMode: "extended",
              rowMode: "array",
            };
            const { fields, rows } = await client.query<unknown[]>(config);
            return { fields: fields.map((field) => field.name), rows };
          },
        },
        args.sql,
      );
      console.log(
        args.format === "json" ? formatJson(result) : formatTable(result),
      );
    } finally {
      await client.end().catch(() => {});
    }
  } catch (error) {
    if (error instanceof ProdReadUsageError) {
      throw error;
    }
    throw new Error(redactConnection(describeError(error), config.url));
  }
}

try {
  await main();
} catch (error) {
  console.error(
    `[실패] 운영 읽기: ${error instanceof Error ? error.message : "알 수 없는 오류"}`,
  );
  process.exitCode = 1;
}
