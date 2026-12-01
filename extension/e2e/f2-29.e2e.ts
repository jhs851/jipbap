/// <reference types="chrome" />
import { insertE2eWeekPlan, resetE2eDatabase } from "../../db/e2e/prepare.ts";
import { connectExtension } from "./connect-extension.ts";
import { expect, test } from "./extension-test.ts";
import { handle, openPanel, panel, week } from "./locators.ts";

/**
 * F2-29 품목에서 쿠팡으로 (상품을 저장하지 않은 품목, design-v2 20.2·20.4·20.5).
 * 쿠팡은 가짜 페이지다. 검색 결과 주소로 옮겨 가는지만 보고, 쿠팡의 검색 결과는 보지 않는다.
 */

const MOKSAL_SEARCH = "돼지 목살 구이용 500g";

function moksalRow(page: Parameters<typeof panel>[0]) {
  return panel(page).getByRole("button", {
    name: /^목살 510 g, 검색 돼지 목살 구이용 500g/,
  });
}

test.beforeEach(async ({ context }) => {
  await resetE2eDatabase();
  await insertE2eWeekPlan(week("2026-12-07", "confirmed"));
  // 계정 서버는 토큰 없는 확장 요청을 401로 돌려준다 (F3-10). 초기화 뒤에 연결한다
  await connectExtension(context);
});

test('1번: 넓은 창(1600)에서 목살을 누르면 지금 탭이 쿠팡 검색 "돼지 목살 구이용 500g"으로 옮겨 가고, 목록은 펼친 채 열어봄이 붙는다', async ({
  context,
}) => {
  const page = await context.newPage();
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("https://www.coupang.com/vp/products/1");
  await openPanel(page);
  await expect(moksalRow(page)).toHaveAccessibleName(
    `목살 510 g, 검색 ${MOKSAL_SEARCH}, 쿠팡에서 열기`,
  );

  await moksalRow(page).click();
  await page.waitForURL((url) => url.pathname === "/np/search");
  expect(new URL(page.url()).searchParams.get("q")).toBe(MOKSAL_SEARCH);
  expect(context.pages()).toHaveLength(2); // 새 탭을 열지 않았다 (처음 빈 탭 + 이 탭)

  await expect(panel(page)).toBeVisible();
  await expect(moksalRow(page)).toHaveAccessibleName(
    `목살 510 g, 검색 ${MOKSAL_SEARCH}, 열어봄, 쿠팡에서 열기`,
  );
  await expect(
    panel(page).locator("li.item").filter({ hasText: "목살" }).first(),
  ).toContainText("열어봄");
});

test("1번: 1600보다 좁은 창(1280)에서는 옮긴 화면에서 목록이 접혀 있다 (쿠팡 내용을 덮지 않게, 20.2)", async ({
  context,
}) => {
  const page = await context.newPage();
  await page.goto("https://www.coupang.com/");
  await openPanel(page);
  await moksalRow(page).click();
  await page.waitForURL((url) => url.pathname === "/np/search");
  await expect(handle(page)).toBeVisible();
  await expect(panel(page)).toBeHidden();
  await handle(page).click();
  await expect(moksalRow(page)).toHaveAccessibleName(/열어봄/);
});

test("키보드로 품목을 연다 (Tab으로 닿고 Enter)", async ({ context }) => {
  const page = await context.newPage();
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("https://www.coupang.com/");
  await openPanel(page);
  await moksalRow(page).focus();
  await page.keyboard.press("Enter");
  await page.waitForURL((url) => url.pathname === "/np/search");
});

test("말풍선 (20.13-1 ②): 좁은 창에서 손잡이를 누르면 안내 말풍선, 닫기 단추와 Esc로 닫힌다. 넓히면 손잡이가 펼친다", async ({
  context,
}) => {
  const page = await context.newPage();
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.goto("https://www.coupang.com/");
  const narrow = page.getByText(
    "창이 좁아 목록을 펼치지 않습니다. 창을 넓히거나 앱의 장보기 탭을 써 주세요.",
  );

  await handle(page).click();
  await expect(narrow).toBeVisible();
  await page.getByRole("button", { name: "알림 닫기" }).click();
  await expect(narrow).toBeHidden();

  await handle(page).click();
  await page.getByRole("button", { name: "알림 닫기" }).focus();
  await page.keyboard.press("Escape");
  await expect(narrow).toBeHidden();

  // 쿠팡 페이지의 다른 곳을 눌러도 닫히지 않는다
  await handle(page).click();
  await page.mouse.click(100, 100);
  await expect(narrow).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 800 });
  await handle(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(narrow).toBeHidden();
});
