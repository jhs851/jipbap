import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CHECK_STEPS,
  findForeignLinks,
  findPreexistingNodeModules,
  parseArgs,
} from "./check.ts";

// 표준 검사(v2 회고 4장)의 안전장치: 메인 트리의 node_modules를 링크·복사로 붙이지 못하게 한다.

let base: string;
let worktree: string;
let outside: string;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "clean-check-test-"));
  worktree = join(base, "repo");
  outside = join(base, "main-tree");
  mkdirSync(join(worktree, "mobile"), { recursive: true });
  mkdirSync(join(worktree, "extension"), { recursive: true });
  mkdirSync(join(outside, "node_modules", "chalk"), { recursive: true });
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

describe("설치 전: worktree에 node_modules가 있으면 멈춘다", () => {
  it("새로 만든 worktree에는 없다", () => {
    expect(findPreexistingNodeModules(worktree)).toEqual([]);
  });

  it("메인 트리의 node_modules를 링크로 붙였으면 찾는다", () => {
    symlinkSync(join(outside, "node_modules"), join(worktree, "node_modules"));
    expect(findPreexistingNodeModules(worktree)).toEqual([
      join(worktree, "node_modules"),
    ]);
  });

  it("복사해 둔 폴더(mobile)도 찾는다", () => {
    mkdirSync(join(worktree, "mobile", "node_modules"));
    expect(findPreexistingNodeModules(worktree)).toEqual([
      join(worktree, "mobile", "node_modules"),
    ]);
  });
});

describe("설치 뒤: worktree 밖을 가리키거나 끊어진 링크를 찾는다", () => {
  it("worktree 안의 .pnpm을 가리키는 링크는 괜찮다", () => {
    const store = join(
      worktree,
      "node_modules",
      ".pnpm",
      "chalk@5",
      "node_modules",
      "chalk",
    );
    mkdirSync(store, { recursive: true });
    symlinkSync(store, join(worktree, "node_modules", "chalk"));
    expect(findForeignLinks(worktree)).toEqual([]);
  });

  it("hoisted 폴더(.pnpm/node_modules)의 링크가 밖을 가리키면 찾는다 (12/1 사고 모양)", () => {
    const hoisted = join(worktree, "node_modules", ".pnpm", "node_modules");
    mkdirSync(hoisted, { recursive: true });
    symlinkSync(join(outside, "node_modules", "chalk"), join(hoisted, "chalk"));
    expect(findForeignLinks(worktree)).toEqual([
      expect.stringContaining("node_modules/.pnpm/node_modules/chalk →"),
    ]);
  });

  it("스코프 폴더 안(@wxt-dev/…)의 끊어진 링크도 찾는다", () => {
    const scope = join(worktree, "extension", "node_modules", "@wxt-dev");
    mkdirSync(scope, { recursive: true });
    symlinkSync(join(base, "gone"), join(scope, "module-react"));
    expect(findForeignLinks(worktree)).toEqual([
      "extension/node_modules/@wxt-dev/module-react → (끊어짐)",
    ]);
  });
});

describe("인자와 검사 목록", () => {
  it("기본은 HEAD를 검사하고 worktree를 지운다", () => {
    expect(parseArgs([])).toEqual({
      ref: "HEAD",
      keep: false,
      here: false,
      only: null,
    });
    expect(parseArgs(["--ref", "fd1b4a3", "--keep"])).toEqual({
      ref: "fd1b4a3",
      keep: true,
      here: false,
      only: null,
    });
  });

  it("GitHub Actions용 --here는 작업 공간 하나를 고를 수 있다 (설계 2장)", () => {
    expect(parseArgs(["--here", "--only", "mobile"])).toEqual({
      ref: "HEAD",
      keep: false,
      here: true,
      only: "mobile",
    });
    expect(parseArgs(["--here"])).toMatchObject({ here: true, only: null });
    expect(parseArgs(["--here", "--only", "web"])).toContain("--only 뒤에는");
    expect(parseArgs(["--only", "mobile"])).toContain("--here와 함께만");
    expect(parseArgs(["--here", "--ref", "abc"])).toContain("--here는");
  });

  it("틀린 인자는 문장으로 거절한다", () => {
    expect(parseArgs(["--ref"])).toContain("--ref 뒤에");
    expect(parseArgs(["--force"])).toContain("모르는 인자");
  });

  it("회고 4장의 검사를 모두 ./node_modules/.bin으로 부른다 (pnpm 스크립트를 거치지 않는다)", () => {
    expect(
      CHECK_STEPS.map((step) => `${step.dir} ${step.bin ?? step.script}`),
    ).toEqual([
      ". next",
      ". tsc",
      ". biome",
      ". next",
      ". scripts/auth-smoke/run.ts",
      ". vitest",
      "mobile tsc",
      "mobile biome",
      "mobile jest",
      "extension tsc",
      "extension biome",
      "extension vitest",
    ]);
    expect(CHECK_STEPS.some((step) => step.bin === "pnpm")).toBe(false);
  });
});
