import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  isInside,
  parseReaderConfig,
  type ReaderConfig,
  readerConfigPath,
  readReaderConfig,
  realPathOf,
  repositoryRoot,
  serializeReaderConfig,
  writeDownloadedFile,
  writeReaderConfig,
} from "./local-files.ts";

// B3-79 2번(저장소 안이면 거절)·3번(접속 값은 저장소 밖 0600 파일에서만). 집 폴더는 임시 폴더로 바꿔 시험한다.

const CONFIG: ReaderConfig = {
  target: "production",
  url: "postgresql://assistant_log_reader.abc:secret@example.pooler.supabase.com:5432/postgres",
  userId: "user-1",
  account: "admin@example.com",
  projectRef: "abc",
  setUpAt: "2027-01-04T00:00:00.000Z",
};

let home: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "ai-logs-home-"));
});

afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

const mode = (path: string) => statSync(path).mode & 0o777;

describe("접속 값 파일", () => {
  it("쓰면 폴더 0700·파일 0600이고, 다시 읽으면 같은 값이다", () => {
    const path = writeReaderConfig(CONFIG, home);
    expect(path).toBe(join(home, ".jipbap", "assistant-log-reader.env"));
    expect(mode(join(home, ".jipbap"))).toBe(0o700);
    expect(mode(path)).toBe(0o600);
    expect(readReaderConfig("production", home)).toEqual(CONFIG);
  });

  it("개발 DB 시험 파일은 운영 파일과 따로다", () => {
    writeReaderConfig({ ...CONFIG, target: "development" }, home);
    expect(existsSync(readerConfigPath("production", home))).toBe(false);
    expect(readReaderConfig("development", home).target).toBe("development");
    expect(() => readReaderConfig("production", home)).toThrow(
      "pnpm ai-logs:setup 를 한 번",
    );
  });

  it("권한이 0600보다 넓으면 읽지 않는다", () => {
    const path = writeReaderConfig(CONFIG, home);
    chmodSync(path, 0o644);
    expect(() => readReaderConfig("production", home)).toThrow("chmod 600");
  });

  it("모양이 틀리거나 운영·개발이 바뀌어 있으면 읽지 않는다", () => {
    const path = writeReaderConfig(CONFIG, home);
    writeFileSync(path, "ASSISTANT_LOG_TARGET=production\n", { mode: 0o600 });
    expect(() => readReaderConfig("production", home)).toThrow(
      "모양이 다릅니다",
    );
    writeFileSync(
      path,
      serializeReaderConfig({ ...CONFIG, target: "development" }),
      {
        mode: 0o600,
      },
    );
    expect(() => readReaderConfig("production", home)).toThrow(
      "모양이 다릅니다",
    );
  });

  it("집 폴더가 저장소 안이면 쓰지도 읽지도 않는다", () => {
    const inside = join(repositoryRoot(), "no-such-home-for-test");
    expect(() => writeReaderConfig(CONFIG, inside)).toThrow("저장소 안");
    expect(existsSync(inside)).toBe(false);
  });

  it("글로 바꾸고 다시 읽으면 같다", () => {
    expect(parseReaderConfig(serializeReaderConfig(CONFIG))).toEqual(CONFIG);
    expect(parseReaderConfig("")).toBeNull();
  });
});

describe("내려받은 파일 저장", () => {
  it("저장소 밖이면 폴더 0700·파일 0600으로 쓴다", () => {
    const directory = join(home, "jipbap-ai-logs");
    const path = writeDownloadedFile(directory, "a.md", "내용");
    expect(readFileSync(path, "utf8")).toBe("내용");
    expect(mode(directory)).toBe(0o700);
    expect(mode(path)).toBe(0o600);
  });

  it("저장소 안이면 거절하고 아무것도 만들지 않는다", () => {
    const inside = join(repositoryRoot(), "docs", "no-such-dir-for-test");
    expect(() => writeDownloadedFile(inside, "a.md", "내용")).toThrow(
      "저장 위치가 이 저장소 안입니다",
    );
    expect(existsSync(inside)).toBe(false);
    expect(() => writeDownloadedFile(repositoryRoot(), "a.md", "x")).toThrow(
      "저장소 안",
    );
    expect(existsSync(join(repositoryRoot(), "a.md"))).toBe(false);
  });

  it("저장소를 가리키는 링크를 거쳐도 실제 경로로 보고 거절한다", () => {
    const link = join(home, "link-to-repo");
    symlinkSync(repositoryRoot(), link);
    expect(() => writeDownloadedFile(join(link, "logs"), "a.md", "x")).toThrow(
      "저장소 안",
    );
    expect(existsSync(join(repositoryRoot(), "logs"))).toBe(false);
  });
});

describe("경로 판단", () => {
  it("isInside는 같은 곳과 아래를 안으로, 이름만 비슷한 옆 폴더는 밖으로 본다", () => {
    expect(isInside("/a/b", "/a/b")).toBe(true);
    expect(isInside("/a/b/c", "/a/b")).toBe(true);
    expect(isInside("/a/bc", "/a/b")).toBe(false);
    expect(isInside("/a", "/a/b")).toBe(false);
  });

  it("realPathOf는 없는 경로도 있는 윗폴더의 실제 경로에 붙인다", () => {
    expect(realPathOf(join(home, "x", "y"))).toBe(
      join(realPathOf(home), "x", "y"),
    );
  });
});
