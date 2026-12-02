import { describe, expect, it } from "vitest";
import { LOCAL_E2E_DATABASE_URL } from "../../db/e2e/local-target.ts";
import { readE2eServerEnv } from "../../db/e2e/server-env.ts";
import { hasAiKey } from "./claude.ts";

// E2E 서버에서는 키가 있어도 실제 AI를 쓰지 않는다 (두 번째 막). 키 값은 지어낸 가짜다.

const KEY = { ANTHROPIC_API_KEY: "sk-ant-fake" };
const SUPABASE_URL =
  "postgresql://postgres.ref:pw@aws-0-ap-northeast-2.pooler.supabase.com:6543/postgres";

describe("hasAiKey", () => {
  it("키가 있고 E2E 서버가 아니면 참 (개발·운영)", () => {
    expect(hasAiKey({ ...KEY, DATABASE_URL: SUPABASE_URL })).toBe(true);
    expect(hasAiKey({ ...KEY })).toBe(true);
  });

  it("키가 없거나 빈 값이면 거짓", () => {
    expect(hasAiKey({ DATABASE_URL: SUPABASE_URL })).toBe(false);
    expect(
      hasAiKey({ ANTHROPIC_API_KEY: "", DATABASE_URL: SUPABASE_URL }),
    ).toBe(false);
  });

  it("오늘 고정(E2E_TODAY)이 켜져 있으면 키가 있어도 거짓", () => {
    expect(
      hasAiKey({ ...KEY, DATABASE_URL: SUPABASE_URL, E2E_TODAY: "2026-12-06" }),
    ).toBe(false);
  });

  it("앱의 DB가 E2E용 로컬 DB면 키가 있어도 거짓", () => {
    expect(hasAiKey({ ...KEY, DATABASE_URL: LOCAL_E2E_DATABASE_URL })).toBe(
      false,
    );
  });

  it("E2E 서버 환경 변수 위에 누가 키를 다시 얹어도 거짓", () => {
    expect(hasAiKey({ ...readE2eServerEnv(), ...KEY })).toBe(false);
  });

  it("Vercel에서는 E2E_TODAY가 꺼진 것으로 보므로 키가 있으면 참", () => {
    expect(
      hasAiKey({
        ...KEY,
        DATABASE_URL: SUPABASE_URL,
        VERCEL: "1",
        E2E_TODAY: "2026-12-06",
      }),
    ).toBe(true);
  });
});
