import { describe, expect, it, vi } from "vitest";
import { getStapleSettingsView } from "../../../data/staples.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import type { StapleSettingsSuccess } from "../../../domain/api-responses.ts";
import { apiRequest } from "../_shared/testing/route-request.ts";

// B2-08 앱용 API: 상시 재고 품목 읽기. 실제 route.ts의 GET을 부른다 (docs/api-v2.md 7.1).
// 추가·해제(4번)는 [ingredientId]/route.test.ts가 본다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET } = await import("./route.ts");

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

async function read(): Promise<StapleSettingsSuccess> {
  const response = await GET(apiRequest("GET", "/api/staples"));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return response.json();
}

describe("B2-08 1번: 기본 설정의 상시 재고 품목", () => {
  it("시드의 상시 재고 6개가 오고, 해제할 수 없는 5개가 먼저다 (removable: false)", async () => {
    const { ok, view } = await read();

    expect(ok).toBe(true);
    expect(view.staples.map((item) => [item.name, item.removable])).toEqual([
      ["김치", false],
      ["다진마늘", false],
      ["고추장", false],
      ["올리브유", false],
      ["소금·후추", false],
      ["단백질 파우더", true],
    ]);
    expect(view.options.map((option) => option.name)).toContain("양파");
  });

  it("view 전체가 웹 설정 화면이 받는 값(getStapleSettingsView)과 같다", async () => {
    expect((await read()).view).toEqual(
      JSON.parse(
        JSON.stringify(await getStapleSettingsView(test.userId, test.db)),
      ),
    );
  });
});
