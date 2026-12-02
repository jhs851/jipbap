import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readE2eServerEnv } from "./server-env.ts";

// E2E 서버가 실제 Claude 키를 받지 않는다. `next start`는 .env.local을 스스로 읽으므로, 키를 빈 값으로 먼저 넣어 두어야 한다.
// 키 값은 지어낸 가짜다. 저장소의 실제 .env.local은 읽지 않는다.

const FAKE_KEY = "sk-ant-fake-key-from-dotenv";
const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));

describe("E2E 서버 환경 변수에는 실제 AI 키가 없다", () => {
  it("readE2eServerEnv의 ANTHROPIC_API_KEY는 빈 값이다 (빠진 것이 아니라 빈 값)", () => {
    const env = readE2eServerEnv();
    expect(Object.hasOwn(env, "ANTHROPIC_API_KEY")).toBe(true);
    expect(env.ANTHROPIC_API_KEY).toBe("");
  });

  it("maestro.sh가 읽는 print-server-env.ts 출력에 `ANTHROPIC_API_KEY=` 줄이 있다", () => {
    const result = spawnSync(
      process.execPath,
      [join(REPO_ROOT, "db/e2e/print-server-env.ts")],
      { encoding: "utf8" },
    );
    expect(result.status).toBe(0);
    expect(result.stdout.split("\n")).toContain("ANTHROPIC_API_KEY=");
  });
});

describe("Next가 .env.local을 읽어도 넘긴 빈 값이 이긴다 (@next/env, next start와 같은 함수)", () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "jipbap-server-env-"));
    writeFileSync(join(dir, ".env.local"), `ANTHROPIC_API_KEY=${FAKE_KEY}\n`);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  // 프로세스 환경을 더럽히지 않게 자식 프로세스에서 loadEnvConfig를 부른다. NODE_ENV=production은 next start와 같다.
  function keyAfterNextLoadsEnv(serverEnv: Record<string, string>): string {
    const nextEnvPath = createRequire(
      createRequire(import.meta.url).resolve("next/package.json"),
    ).resolve("@next/env");
    const script = `
      const { loadEnvConfig } = require(${JSON.stringify(nextEnvPath)});
      loadEnvConfig(${JSON.stringify(dir)}, false, { info() {}, error() {} });
      process.stdout.write(JSON.stringify(process.env.ANTHROPIC_API_KEY ?? null));
    `;
    const result = spawnSync(process.execPath, ["-e", script], {
      encoding: "utf8",
      env: { PATH: process.env.PATH, NODE_ENV: "production", ...serverEnv },
    });
    expect(result.status, result.stderr).toBe(0);
    return JSON.parse(result.stdout) as string;
  }

  it("대조: 키를 넘기지 않으면 .env.local의 키가 들어간다 (그래서 막아야 한다)", () => {
    expect(keyAfterNextLoadsEnv({})).toBe(FAKE_KEY);
  });

  it("readE2eServerEnv를 넘기면 키는 빈 값 그대로다", () => {
    expect(keyAfterNextLoadsEnv({ ...readE2eServerEnv() })).toBe("");
  });
});
