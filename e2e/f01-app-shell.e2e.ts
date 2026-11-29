import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

// 화면 4개 (docs/design.md 1.1). 식단 화면의 제목은 보이지 않고 스크린리더에만 읽힌다 (2.1).
const SCREENS = [
  { tab: "식단", path: "/", heading: "식단" },
  { tab: "장보기", path: "/shopping", heading: "장보기" },
  { tab: "레시피", path: "/recipes", heading: "레시피" },
  { tab: "설정", path: "/settings", heading: "설정" },
] as const;

type Screen = (typeof SCREENS)[number];

const [PLAN, SHOPPING, , SETTINGS] = SCREENS;

// docs/design.md 1.3의 색 값을 브라우저가 돌려주는 rgb 표기로 옮긴 것
const COLORS = {
  dark: {
    canvas: "rgb(18, 20, 23)", // #121417
    ink: "rgb(242, 243, 245)", // #F2F3F5
    accent: "rgb(165, 180, 252)", // #A5B4FC
  },
  light: {
    canvas: "rgb(244, 245, 247)", // #F4F5F7
    ink: "rgb(22, 24, 29)", // #16181D
    accent: "rgb(61, 76, 194)", // #3D4CC2
  },
} as const;

function tabBar(page: Page) {
  return page.getByRole("navigation", { name: "주요 화면" });
}

function tabLink(page: Page, name: string) {
  return tabBar(page).getByRole("link", { name, exact: true });
}

// 지금 보이는 화면이 그 화면인지: 주소, 제목, "현재 페이지"로 알려지는 탭
async function expectScreen(page: Page, screen: Screen) {
  await expect(page).toHaveURL(screen.path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    screen.heading,
  );
  await expect(tabBar(page).locator('[aria-current="page"]')).toHaveText(
    screen.tab,
  );
}

test("F-01 1번: 앱을 처음 열면 식단 화면이 나온다", async ({ page }) => {
  await page.goto("/");

  await expectScreen(page, PLAN);
});

for (const from of SCREENS) {
  test(`F-01 2번: ${from.tab} 화면에서 하단 탭으로 나머지 3개 화면에 간다`, async ({
    page,
  }) => {
    for (const to of SCREENS.filter((screen) => screen !== from)) {
      await page.goto(from.path);
      await expectScreen(page, from);

      await tabLink(page, to.tab).click();

      await expectScreen(page, to);
    }
  });
}

test("F-01 3번: 브라우저 뒤로 가기를 누르면 직전 화면으로 돌아간다", async ({
  page,
}) => {
  await page.goto("/");
  await tabLink(page, SHOPPING.tab).click();
  await expectScreen(page, SHOPPING);
  await tabLink(page, SETTINGS.tab).click();
  await expectScreen(page, SETTINGS);

  await page.goBack();
  await expectScreen(page, SHOPPING);

  await page.goBack();
  await expectScreen(page, PLAN);
});

test("F-01 4번, fe 공통: 폭 360과 430에서 가로 스크롤이 없고 하단 탭이 화면 아래에 붙어 있다", async ({
  page,
}) => {
  const viewport = page.viewportSize();
  expect([360, 430]).toContain(viewport?.width);

  for (const screen of SCREENS) {
    await page.goto(screen.path);

    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);

    // 탭 막대: 높이 56px, 화면 아래 끝 (docs/design.md 1.1)
    const bar = await tabBar(page).boundingBox();
    expect(bar?.height).toBe(56);
    expect((bar?.y ?? 0) + (bar?.height ?? 0)).toBe(viewport?.height);

    // 탭 4개가 순서대로 있고, 누르는 영역이 44 × 44px 이상이다 (1.5)
    const links = tabBar(page).getByRole("link");
    await expect(links).toHaveText(SCREENS.map(({ tab }) => tab));
    for (const link of await links.all()) {
      const box = await link.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
  }
});

test.describe("F-01 5번: 화면 모드는 폰 설정을 따른다", () => {
  test.use({ colorScheme: "dark" });

  async function expectColors(
    page: Page,
    colors: (typeof COLORS)[keyof typeof COLORS],
  ) {
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      colors.canvas,
    );
    await expect(page.locator("body")).toHaveCSS("color", colors.ink);
    await expect(tabLink(page, SHOPPING.tab)).toHaveCSS("color", colors.accent);
    await expect(tabBar(page)).toHaveCSS("background-color", colors.canvas);
  }

  test("어두운 화면 설정이면 어두운 벌, 밝은 화면으로 바꾸고 다시 로드하면 밝은 벌로 보인다", async ({
    page,
  }) => {
    await page.goto(SHOPPING.path);
    await expectColors(page, COLORS.dark);

    await page.emulateMedia({ colorScheme: "light" });
    await page.reload();

    await expectColors(page, COLORS.light);
  });

  test("앱 안에 화면 모드를 바꾸는 버튼이나 설정 항목이 없다", async ({
    page,
  }) => {
    const modeControlName = /화면 모드|다크|라이트|어두운|밝은|테마/;

    for (const screen of SCREENS) {
      await page.goto(screen.path);
      await expectScreen(page, screen);

      for (const role of [
        "button",
        "link",
        "switch",
        "checkbox",
        "radio",
        "combobox",
      ] as const) {
        await expect(
          page.getByRole(role, { name: modeControlName }),
        ).toHaveCount(0);
      }
    }
  });
});

test("fe 공통: 하단 탭을 키보드(Tab, Enter)로 조작할 수 있고 포커스 테두리가 보인다", async ({
  page,
}) => {
  // 첫 탭에 포커스를 둔 채 시작한다. 네 화면 모두 내용 안에 누르는 곳이 있어(설정은 F-10부터 입력 칸) Tab만으로는 탭까지 멀다
  await page.goto(SETTINGS.path);
  await tabLink(page, PLAN.tab).focus();
  await expect(tabLink(page, PLAN.tab)).toBeFocused();
  await page.keyboard.press("Tab");
  const shoppingTab = tabLink(page, SHOPPING.tab);
  await expect(shoppingTab).toBeFocused();

  // 포커스 테두리: 2px accent. 하단 탭은 화면 끝에 붙어 있어 안쪽에 그린다 (docs/design.md 1.7)
  await expect(shoppingTab).toHaveCSS("outline-style", "solid");
  await expect(shoppingTab).toHaveCSS("outline-width", "2px");
  await expect(shoppingTab).toHaveCSS("outline-offset", "-2px");

  await page.keyboard.press("Enter");

  await expectScreen(page, SHOPPING);
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`fe 공통: 접근성 자동 검사 (${colorScheme === "dark" ? "어두운" : "밝은"} 화면)`, () => {
    test.use({ colorScheme });

    test("화면 4개에서 axe 위반(이름 없는 링크, 대비 부족 등)이 없다", async ({
      page,
    }) => {
      for (const screen of SCREENS) {
        await page.goto(screen.path);
        await expectScreen(page, screen);

        // 설정의 상시 재고 추가 선택 칸은 안내 글자 "품목 고르기"를 ink-disabled로 보인다. design.md 1.3은 안내 글자를
        // 대비 기준 예외로 두지만 axe는 잰다. e2e/f10-settings.e2e.ts와 같이 빼고 검사한다 (F-10 fe 보고, designer 확인 대기)
        const { violations } = await new AxeBuilder({ page })
          .exclude('select[aria-label="상시 재고에 추가할 품목"]')
          .analyze();

        expect(violations, `${screen.tab} 화면`).toEqual([]);
      }
    });
  });
}

test('F-01 6번: 없는 주소로 들어오면 "페이지를 찾을 수 없습니다"가 보이고, 식단 화면으로 갈 수 있다', async ({
  page,
}) => {
  await page.goto("/abc");

  await expect(
    page.getByRole("heading", { level: 1, name: "페이지를 찾을 수 없습니다" }),
  ).toBeVisible();
  await expect(
    page.getByText("주소가 바뀌었거나 없는 화면입니다."),
  ).toBeVisible();
  // 하단 탭은 그대로 보이고, 어느 탭도 지금 화면이 아니다
  await expect(tabBar(page).getByRole("link")).toHaveCount(4);
  await expect(tabBar(page).locator('[aria-current="page"]')).toHaveCount(0);

  await page.getByRole("link", { name: "식단 화면으로 가기" }).click();

  // 주를 싣지 않은 주소라 오늘(E2E_TODAY 2026-12-02)이 속한 주가 열린다
  await expectScreen(page, PLAN);
  await expect(
    page.getByRole("heading", { level: 2, name: "11.30(월) ~ 12.6(일)" }),
  ).toBeVisible();
});
