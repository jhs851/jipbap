import { afterEach, describe, expect, it, vi } from "vitest";
import { createAppPool } from "./client.ts";
import { LOCAL_E2E_DATABASE_URL } from "./e2e/local-target.ts";

// 앱의 연결 풀이 Vercel의 attachDatabasePool에 붙는지 본다 (docs/stack.md 3.5).
// 접속은 하지 않는다. 풀은 만들 때 접속하지 않고 첫 질의 때 접속한다.
// 실제로 질의가 도는지는 같은 풀을 쓰는 E2E(로컬 DB)가 확인한다.

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("createAppPool", () => {
  it("pg 풀로 알아보고, 연결이 풀로 돌아올 때 쓸 정리 동작을 하나 붙인다", async () => {
    vi.stubEnv("DATABASE_URL", LOCAL_E2E_DATABASE_URL);
    const pool = createAppPool();
    try {
      // 지원하지 않는 풀이면 attachDatabasePool이 예외를 던진다. 여기까지 왔으면 pg 풀로 알아본 것이다.
      expect(pool.listenerCount("release")).toBe(1);
      expect(pool.options.max).toBe(1);
    } finally {
      await pool.end();
    }
  });

  it("DATABASE_URL이 없으면 지금처럼 변수 이름이 든 오류를 낸다", () => {
    vi.stubEnv("DATABASE_URL", "");
    expect(() => createAppPool()).toThrow("DATABASE_URL 값이 없습니다");
  });
});
