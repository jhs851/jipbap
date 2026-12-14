import {
  chmodSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { repositoryRoot } from "../assistant-log/local-files.ts";
import {
  devAdminFolder,
  devAdminPasswordPath,
  readDevAdminPasswordFile,
  writeDevAdminPasswordFile,
} from "./password-file.ts";

// B3-56 2번: 비밀번호는 저장소 밖 파일(0600)에만 있다. 임시 폴더를 홈으로 쓴다.

const CONTENT = {
  purpose: "시험",
  email: "dev-admin@example.com",
  password: "test-only-password-0000",
  createdAt: "2026-12-14T00:00:00.000Z",
};

let home: string;
let fakeRepo: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "dev-admin-home-"));
  fakeRepo = mkdtempSync(join(tmpdir(), "dev-admin-repo-"));
});
afterEach(() => {
  rmSync(home, { recursive: true, force: true });
  rmSync(fakeRepo, { recursive: true, force: true });
});

describe("개발용 관리자 비밀번호 파일", () => {
  it("없으면 null, 쓰면 폴더 0700·파일 0600이고 그대로 읽힌다", () => {
    expect(readDevAdminPasswordFile(home, fakeRepo)).toBeNull();
    const path = writeDevAdminPasswordFile(CONTENT, home, fakeRepo);
    expect(path).toBe(devAdminPasswordPath(home));
    expect(statSync(devAdminFolder(home)).mode & 0o777).toBe(0o700);
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(readDevAdminPasswordFile(home, fakeRepo)).toEqual(CONTENT);
  });

  it("다른 사람이 읽을 수 있으면 읽지 않는다", () => {
    const path = writeDevAdminPasswordFile(CONTENT, home, fakeRepo);
    chmodSync(path, 0o644);
    expect(() => readDevAdminPasswordFile(home, fakeRepo)).toThrow(
      /나 말고도 읽을 수 있습니다/,
    );
  });

  it("자리가 저장소 안이면 쓰지도 읽지도 않는다", () => {
    expect(() =>
      writeDevAdminPasswordFile(CONTENT, home, realpathSync(home)),
    ).toThrow(/저장소 안/);
    expect(() => readDevAdminPasswordFile(home, realpathSync(home))).toThrow(
      /저장소 안/,
    );
  });

  it("기본 자리는 실제 저장소 밖 ~/jipbap-dev/dev-admin.json이다", () => {
    expect(devAdminPasswordPath()).toMatch(/jipbap-dev\/dev-admin\.json$/);
    expect(devAdminPasswordPath().startsWith(repositoryRoot())).toBe(false);
  });
});
