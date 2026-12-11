import { describe, expect, it } from "vitest";
import { checkServerTarget } from "./target.ts";

// B3-61 2번: qa 스크립트는 이 PC의 E2E 서버에만 보내고 운영 주소를 거절한다.

describe("checkServerTarget", () => {
  it("주소를 주지 않으면 E2E 서버(127.0.0.1:3100)다", () => {
    expect(checkServerTarget(undefined, {})).toEqual({
      ok: true,
      base: "http://127.0.0.1:3100",
    });
  });

  it("E2E 서버 주소 그대로는 받는다 (끝의 / 는 뗀다)", () => {
    expect(checkServerTarget("http://127.0.0.1:3100/", {})).toEqual({
      ok: true,
      base: "http://127.0.0.1:3100",
    });
  });

  it.each([
    "https://jipbap.example.com",
    "https://jipbap.vercel.app",
    "http://localhost:3100",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3207",
    "https://127.0.0.1:3100",
    "http://192.168.0.10:3100",
    "postgres://127.0.0.1:3100",
    "주소 아님",
  ])("%s 는 거절한다", (base) => {
    const result = checkServerTarget(base, {});
    expect(result.ok).toBe(false);
  });

  it("Vercel 위에서는 E2E 주소여도 거절한다", () => {
    expect(checkServerTarget(undefined, { VERCEL: "1" }).ok).toBe(false);
  });
});
