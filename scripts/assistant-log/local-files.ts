/**
 * 내려받기가 다루는 이 컴퓨터의 파일 두 가지 (api-v3 19.8, B3-79 2·3번).
 *
 * 1. 접속 값 파일 `~/.jipbap/assistant-log-reader.env` (개발 DB 시험은 `assistant-log-reader.dev.env`)
 *    - 읽기 전용 역할의 주소와 그 역할이 볼 수 있는 한 사람의 번호. 운영 관리자 비밀번호가 아니다.
 *    - 폴더 0700, 파일 0600, 저장소 밖. 권한이 넓거나 저장소 안이면 읽지 않는다.
 *    - 명령은 이 파일에서만 읽는다. 환경 변수·명령 줄 인자로 받지 않아 셸 기록에 남지 않는다.
 * 2. 내려받은 파일의 폴더 (기본 `~/jipbap-ai-logs/`, 0700, 파일 0600). 실제 경로가 저장소 안이면 거절한다.
 */
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
} from "node:path";
import { parseEnv } from "node:util";

export type ReaderTarget = "production" | "development";

export type ReaderConfig = {
  target: ReaderTarget;
  /** 읽기 전용 역할의 세션 풀러 주소 (비밀번호 포함) */
  url: string;
  /** 정책이 허락한 한 사람의 번호. 내려받기 조회도 이 번호로 거른다(DB 정책과 함께 두 겹). */
  userId: string;
  /** 그 사람의 이메일 (파일 머리에 보이려고) */
  account: string;
  projectRef: string;
  setUpAt: string;
};

/** 이 저장소의 맨 위 폴더 (scripts/assistant-log/에서 두 칸 위). 실제 경로로 돌려준다. */
export function repositoryRoot(): string {
  return realpathSync(resolve(import.meta.dirname, "..", ".."));
}

export function readerConfigDirectory(home = homedir()): string {
  return join(home, ".jipbap");
}

export function readerConfigPath(
  target: ReaderTarget,
  home = homedir(),
): string {
  return join(
    readerConfigDirectory(home),
    target === "production"
      ? "assistant-log-reader.env"
      : "assistant-log-reader.dev.env",
  );
}

export function defaultOutputDirectory(home = homedir()): string {
  return join(home, "jipbap-ai-logs");
}

/** child가 parent 안(같은 곳 포함)인가. 둘 다 실제 경로로 넘긴다. */
export function isInside(child: string, parent: string): boolean {
  const rel = relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

/**
 * 아직 없을 수도 있는 경로의 실제 경로. 있는 가장 가까운 윗폴더를 실제 경로로 바꾸고 나머지를 붙인다.
 * 그래서 `~/링크/새폴더`처럼 링크가 저장소를 가리키는 경우도 저장소 안으로 본다.
 */
export function realPathOf(path: string): string {
  const absolute = resolve(path);
  if (existsSync(absolute)) {
    return realpathSync(absolute);
  }
  const parent = dirname(absolute);
  if (parent === absolute) {
    return absolute;
  }
  return join(realPathOf(parent), basename(absolute));
}

const KEYS = {
  target: "ASSISTANT_LOG_TARGET",
  url: "ASSISTANT_LOG_READER_URL",
  userId: "ASSISTANT_LOG_USER_ID",
  account: "ASSISTANT_LOG_ACCOUNT",
  projectRef: "ASSISTANT_LOG_PROJECT_REF",
  setUpAt: "ASSISTANT_LOG_SET_UP_AT",
} as const satisfies Record<keyof ReaderConfig, string>;

/** 접속 값 파일의 글 (순수). */
export function serializeReaderConfig(config: ReaderConfig): string {
  return [
    "# 집밥 플래너 말로 시키기 기록 내려받기의 접속 값 (pnpm ai-logs:setup이 만듦). 다른 곳에 옮기거나 보여 주지 않습니다.",
    "# 읽기 전용 역할이라 이 파일로는 아래 한 사람의 기록과 AI 사용량만 읽힙니다. 새었다고 생각되면 setup을 다시 돌려 비밀번호를 바꿉니다.",
    ...Object.entries(KEYS).map(
      ([field, key]) => `${key}=${config[field as keyof ReaderConfig]}`,
    ),
    "",
  ].join("\n");
}

/** 접속 값 파일의 글을 읽는다 (순수). 빠진 값이 있으면 null. */
export function parseReaderConfig(text: string): ReaderConfig | null {
  const env = parseEnv(text);
  const read = (key: string) => {
    const value = env[key]?.trim();
    return value === undefined || value === "" ? null : value;
  };
  const target = read(KEYS.target);
  const url = read(KEYS.url);
  const userId = read(KEYS.userId);
  const account = read(KEYS.account);
  const projectRef = read(KEYS.projectRef);
  const setUpAt = read(KEYS.setUpAt);
  if (
    (target !== "production" && target !== "development") ||
    url === null ||
    userId === null ||
    account === null ||
    projectRef === null ||
    setUpAt === null
  ) {
    return null;
  }
  return { target, url, userId, account, projectRef, setUpAt };
}

export function assertOutsideRepository(path: string, what: string): void {
  if (isInside(realPathOf(path), repositoryRoot())) {
    throw new Error(
      `${what} 이 저장소 안입니다. 저장소 밖 경로를 써 주세요. 아무것도 쓰지 않았습니다.`,
    );
  }
}

/** 접속 값 파일을 쓴다 (폴더 0700, 파일 0600). */
export function writeReaderConfig(
  config: ReaderConfig,
  home = homedir(),
): string {
  const directory = readerConfigDirectory(home);
  const path = readerConfigPath(config.target, home);
  assertOutsideRepository(path, "접속 값 파일이");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  chmodSync(directory, 0o700);
  writeFileSync(path, serializeReaderConfig(config), { mode: 0o600 });
  chmodSync(path, 0o600);
  return path;
}

/** 접속 값 파일을 읽는다. 없거나, 권한이 0600보다 넓거나, 저장소 안이거나, 모양이 틀리면 거절한다. */
export function readReaderConfig(
  target: ReaderTarget,
  home = homedir(),
): ReaderConfig {
  const path = readerConfigPath(target, home);
  const setupCommand =
    target === "production"
      ? "pnpm ai-logs:setup"
      : "pnpm ai-logs:setup --dev --email <이메일>";
  if (!existsSync(path)) {
    throw new Error(
      `접속 값 파일(${path})이 없습니다. 먼저 ${setupCommand} 를 한 번 돌려 주세요.`,
    );
  }
  assertOutsideRepository(path, "접속 값 파일이");
  if ((statSync(path).mode & 0o077) !== 0) {
    throw new Error(
      `접속 값 파일(${path})을 나 말고도 읽을 수 있게 되어 있어 읽지 않았습니다. chmod 600 ${path} 로 고친 뒤 다시 돌려 주세요.`,
    );
  }
  const config = parseReaderConfig(readFileSync(path, "utf8"));
  if (config === null || config.target !== target) {
    throw new Error(
      `접속 값 파일(${path})의 모양이 다릅니다. ${setupCommand} 를 다시 돌려 주세요.`,
    );
  }
  return config;
}

/**
 * 내려받은 파일을 저장한다 (폴더 0700, 파일 0600). 폴더의 실제 경로가 저장소 안이면 만들기 전에 거절한다.
 * 저장한 파일의 경로를 돌려준다.
 */
export function writeDownloadedFile(
  directory: string,
  fileName: string,
  text: string,
): string {
  assertOutsideRepository(directory, "저장 위치가");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  // 만든 뒤 다시 본다 (그 사이 링크로 바뀌는 경우)
  assertOutsideRepository(directory, "저장 위치가");
  const path = join(realpathSync(directory), fileName);
  writeFileSync(path, text, { mode: 0o600 });
  chmodSync(path, 0o600);
  return path;
}
