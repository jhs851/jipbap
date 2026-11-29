import { describe, expect, it } from "vitest";
import { DELETE, GET, PATCH, POST, PUT } from "./route.ts";

// B2-01 3번: API 문서(v2)에 없는 주소는 서버 오류나 HTML 404가 아니라 404 { ok: false, reason: "unknown_endpoint" }다.

describe("GET·POST·PUT·PATCH·DELETE /api/<없는 주소>", () => {
  it.each([
    ["GET", GET],
    ["POST", POST],
    ["PUT", PUT],
    ["PATCH", PATCH],
    ["DELETE", DELETE],
  ])("%s는 404 unknown_endpoint", async (_method, handler) => {
    const response = handler();
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "unknown_endpoint",
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
