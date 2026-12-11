/**
 * `pnpm ai-logs:setup`·`pnpm ai-logs:download`의 명령 줄 읽기 (순수, api-v3 19.8).
 * 계정은 고르지 않는다(늘 관리자 = 심바). 개발 DB 시험만 `--dev --email`로 다른 계정을 고른다.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export const SETUP_USAGE =
  "쓰는 법: pnpm ai-logs:setup  (개발 DB 시험: pnpm ai-logs:setup --dev --email <이메일>)";
export const DOWNLOAD_USAGE =
  "쓰는 법: pnpm ai-logs:download --from 2027-01-05 --to 2027-01-11  (한국 날짜, 양끝 포함. 저장 위치를 바꾸려면 --out <폴더>, 개발 DB 시험은 --dev)";

export type SetupArgs =
  | { target: "production" }
  | { target: "development"; email: string };

export type DownloadArgs = {
  target: "production" | "development";
  from: string;
  to: string;
  out: string | null;
  /** [start, end) — 한국 날짜 from 0시부터 to 다음 날 0시 전까지 */
  start: Date;
  end: Date;
};

export class UsageError extends Error {
  override name = "UsageError";
}

/** `--name value` 모양만 받는다. 모르는 이름, 값 없는 이름, 같은 이름 두 번은 거절한다. */
function readOptions(
  argv: readonly string[],
  valueNames: readonly string[],
  flagNames: readonly string[],
  usage: string,
): { values: Map<string, string>; flags: Set<string> } {
  const values = new Map<string, string>();
  const flags = new Set<string>();
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? "";
    // pnpm이 넘기는 구분자
    if (arg === "--") {
      continue;
    }
    const name = arg.startsWith("--") ? arg.slice(2) : null;
    if (name !== null && flagNames.includes(name) && !flags.has(name)) {
      flags.add(name);
      continue;
    }
    const value = argv[index + 1];
    if (
      name === null ||
      !valueNames.includes(name) ||
      values.has(name) ||
      value === undefined ||
      value.startsWith("--")
    ) {
      throw new UsageError(`알 수 없는 입력입니다: ${arg}\n${usage}`);
    }
    values.set(name, value);
    index += 1;
  }
  return { values, flags };
}

export function parseSetupArgs(argv: readonly string[]): SetupArgs {
  const { values, flags } = readOptions(argv, ["email"], ["dev"], SETUP_USAGE);
  const email = values.get("email");
  if (!flags.has("dev")) {
    if (email !== undefined) {
      throw new UsageError(
        `운영에서는 계정을 고르지 않습니다(늘 관리자 계정). --email은 --dev와 함께만 씁니다.\n${SETUP_USAGE}`,
      );
    }
    return { target: "production" };
  }
  if (email === undefined || !email.includes("@")) {
    throw new UsageError(
      `개발 DB 시험은 기록을 볼 계정의 이메일이 필요합니다.\n${SETUP_USAGE}`,
    );
  }
  return { target: "development", email: email.trim().toLowerCase() };
}

/** 한국 날짜(YYYY-MM-DD) 0시의 실제 시각. 없는 날짜(2월 30일 등)는 null. */
export function kstDayStart(date: string): Date | null {
  const match = DATE_PATTERN.exec(date);
  if (match === null) {
    return null;
  }
  const [year, month, day] = [match[1], match[2], match[3]].map(Number) as [
    number,
    number,
    number,
  ];
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return new Date(utc - KST_OFFSET_MS);
}

export function parseDownloadArgs(argv: readonly string[]): DownloadArgs {
  const { values, flags } = readOptions(
    argv,
    ["from", "to", "out"],
    ["dev"],
    DOWNLOAD_USAGE,
  );
  const from = values.get("from");
  const to = values.get("to");
  if (from === undefined || to === undefined) {
    throw new UsageError(
      `기간(--from, --to)을 넣어 주세요.\n${DOWNLOAD_USAGE}`,
    );
  }
  const start = kstDayStart(from);
  const toStart = kstDayStart(to);
  if (start === null || toStart === null) {
    throw new UsageError(
      `날짜는 2027-01-05처럼 연-월-일로 넣어 주세요.\n${DOWNLOAD_USAGE}`,
    );
  }
  if (start.getTime() > toStart.getTime()) {
    throw new UsageError(
      `시작 날짜(--from)가 끝 날짜(--to)보다 늦습니다.\n${DOWNLOAD_USAGE}`,
    );
  }
  return {
    target: flags.has("dev") ? "development" : "production",
    from,
    to,
    out: values.get("out") ?? null,
    start,
    end: new Date(toStart.getTime() + DAY_MS),
  };
}

/** 저장 파일 이름. 개발 DB에서 받은 것은 이름으로 구분한다. */
export function downloadFileName(args: DownloadArgs): string {
  const prefix =
    args.target === "production" ? "assistant-log" : "assistant-log-dev";
  return `${prefix}_${args.from}_${args.to}.md`;
}
