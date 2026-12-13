/**
 * `pnpm ai-logs:download --from 2027-01-05 --to 2027-01-11` — 말로 시키기 기록 내려받기 (api-v3 19.8, B3-79).
 *
 * - 접속 값은 `~/.jipbap/assistant-log-reader.env`에서만 읽는다(`ai-logs:setup`이 만듦). 그 역할은 한 사람(심바)의 기록만 읽는다.
 * - 계정은 고르지 않는다. 기간만 넣는다(한국 날짜, 양끝 포함).
 * - 저장 위치는 기본 `~/jipbap-ai-logs/`(0700, 파일 0600). `--out`으로 바꿀 수 있지만 저장소 안이면 거절한다.
 * - 화면에는 줄 수와 파일 경로만 찍는다(기록 내용은 찍지 않는다).
 * - 개발 DB 시험: `--dev`를 붙이면 `~/.jipbap/assistant-log-reader.dev.env`를 쓴다.
 */
import { Client } from "pg";
import { describeError } from "../../db/run-script.ts";
import { readTlsOptions } from "../../db/tls.ts";
import { downloadFileName, parseDownloadArgs, UsageError } from "./args.ts";
import { formatAssistantLogFile } from "./format.ts";
import {
  assertOutsideRepository,
  defaultOutputDirectory,
  readReaderConfig,
  writeDownloadedFile,
} from "./local-files.ts";
import { readDownloadedLogs } from "./read-logs.ts";

const CONNECT_TIMEOUT_MS = 10_000;

async function main(): Promise<void> {
  const args = parseDownloadArgs(process.argv.slice(2));
  const config = readReaderConfig(args.target);
  const directory = args.out ?? defaultOutputDirectory();
  const fileName = downloadFileName(args);
  // 저장소 안이면 DB에 접속하기 전에 거절한다 (B3-79 2번)
  assertOutsideRepository(directory, "저장 위치가");

  const client = new Client({
    connectionString: config.url,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    ssl: readTlsOptions(),
  });
  await client.connect();
  let logs: Awaited<ReturnType<typeof readDownloadedLogs>>;
  try {
    logs = await readDownloadedLogs(client, {
      userId: config.userId,
      start: args.start,
      end: args.end,
    });
  } catch (error) {
    // 기록 표(0049)가 없던 때 setup을 돌렸으면 그 표의 권한이 없다 (api-v3 19.12 "순서")
    if (
      error instanceof Error &&
      "code" in error &&
      (error.code === "42501" || error.code === "42P01")
    ) {
      throw new UsageError(
        "이 접속 값으로는 기록 표를 읽을 수 없습니다. 기록 표가 DB에 들어오기 전에 setup을 돌렸을 수 있습니다. pnpm ai-logs:setup 을 한 번 더 돌려 주세요.",
      );
    }
    throw error;
  } finally {
    await client.end();
  }

  const text = formatAssistantLogFile({
    from: args.from,
    to: args.to,
    account: config.account,
    target: config.target,
    downloadedAt: new Date(),
    logs,
  });
  const path = writeDownloadedFile(directory, fileName, text);
  console.log(`[성공] 기록 ${logs.length}줄을 저장했습니다: ${path}`);
}

try {
  await main();
} catch (error) {
  console.error(
    `[실패] 기록 내려받기: ${error instanceof UsageError ? error.message : describeError(error)}`,
  );
  process.exitCode = 1;
}
