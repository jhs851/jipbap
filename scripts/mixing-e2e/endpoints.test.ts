import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { ENDPOINTS, endpointKeyOf } from "./endpoints.ts";

// 두 계정 섞임 회귀 검사의 주소 표(endpoints.ts)가 실제 app/api/**/route.ts와 같은지 본다.
// 주소 목록을 손으로 맞추지 않는다: route.ts를 모두 찾아 내보낸 메서드를 읽는다 (session-required.b3-02와 같은 방법).
// 새 주소가 생겼는데 표에 없으면 여기서 실패한다. 표에 "call"로 넣으면 섞임 검사(run.ts)가 그 주소를 부를 때까지 실패한다.

vi.mock(
  "../../db/client.ts",
  async () => (await import("../../data/testing/app-db-mock.ts")).appDbMock,
);

const API_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../app/api",
);
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

async function routeKeys(): Promise<string[]> {
  const files = readdirSync(API_DIR, {
    recursive: true,
    encoding: "utf8",
  }).filter((file) => file.endsWith(`${sep}route.ts`) || file === "route.ts");
  const keys: string[] = [];
  for (const file of files) {
    const dir = dirname(file).split(sep).join("/");
    const module = (await import(join(API_DIR, file))) as Record<
      string,
      unknown
    >;
    for (const method of METHODS) {
      if (typeof module[method] === "function") keys.push(`${method} ${dir}`);
    }
  }
  return keys.sort();
}

describe("섞임 회귀 검사의 주소 표", () => {
  it("app/api의 route.ts가 내보낸 메서드와 표의 열쇠가 하나도 어긋나지 않는다", async () => {
    const actual = await routeKeys();
    const table = Object.keys(ENDPOINTS).sort();
    expect({
      표에_없는_주소: actual.filter((key) => !table.includes(key)),
      코드에_없는_주소: table.filter((key) => !actual.includes(key)),
    }).toEqual({ 표에_없는_주소: [], 코드에_없는_주소: [] });
  });

  it("표의 주소는 모두 API 문서(docs/api-v2.md·api-v3.md)에 경로 그대로 적혀 있다", () => {
    const docs = ["api-v2.md", "api-v3.md"]
      .map((name) => readFileSync(resolve(API_DIR, "../../docs", name), "utf8"))
      .join("\n");
    // "meals/[date]/[slot]/out" → "/api/meals/{date}/{slot}/out", "auth/[...all]" → "/api/auth/*".
    // 문서는 메서드를 "GET·PUT /api/…"처럼 묶어 적으므로 경로만 본다. 없는 주소 잡기([...path])는 문서 주소가 아니다
    const missing = [
      ...new Set(Object.keys(ENDPOINTS).map((key) => key.split(" ")[1])),
    ]
      .filter((dir) => dir !== "[...path]")
      .map(
        (dir) =>
          `/api/${dir.replace(/\[\.\.\.\w+\]/, "*").replace(/\[(\w+)\]/g, "{$1}")}`,
      )
      .filter((path) => !docs.includes(path));
    expect(missing).toEqual([]);
  });

  it("부르지 않는 주소에는 이유가 적혀 있다", () => {
    for (const [key, plan] of Object.entries(ENDPOINTS)) {
      if (plan !== "call") expect(plan.skip.trim(), key).not.toBe("");
    }
  });

  it("실제 요청 주소를 표의 열쇠로 바꾼다 (고정 칸이 많은 주소가 먼저)", () => {
    expect(endpointKeyOf("PUT", "/api/meals/2026-12-10/lunch/recipe")).toBe(
      "PUT meals/[date]/[slot]/recipe",
    );
    expect(endpointKeyOf("POST", "/api/recipes/nutrition-estimate")).toBe(
      "POST recipes/nutrition-estimate",
    );
    expect(endpointKeyOf("GET", "/api/recipes/40")).toBe(
      "GET recipes/[recipeId]",
    );
    expect(endpointKeyOf("GET", "/api/recipes")).toBe("GET recipes");
    expect(endpointKeyOf("POST", "/api/auth/sign-in/email")).toBe(
      "POST auth/[...all]",
    );
    expect(endpointKeyOf("GET", "/api/weeks/2026-12-07/plan?x=1")).toBe(
      "GET weeks/[weekStart]/plan",
    );
    expect(endpointKeyOf("GET", "/api/nope")).toBe("GET [...path]");
    expect(endpointKeyOf("PATCH", "/api/recipes")).toBe("PATCH [...path]");
  });
});
