import { describe, expect, it } from "vitest";
import {
  autoCartViewOf,
  type ExtensionAutoCartView,
  withAutoCartValues,
} from "./auto-cart-consent.ts";
import {
  AUTO_CART_CONSENT_E2E_VERSION,
  AUTO_CART_CONSENT_VERSION,
  AUTO_CART_CONSENT_VERSIONS,
} from "./auto-cart-consent-versions.ts";
import { EXTENSION_CLIENTS, extensionClientOf } from "./extension-client.ts";
import type {
  ShoppingItemView,
  ShoppingListView,
} from "./shopping-list-view.ts";

// 묶음 라 B3-49 (docs/api-v3.md 10.3): 확장 토큰에 줄 자동 담기 상태와, on이 아닐 때 채울 수량을 빼는 것.

describe("extensionClientOf (10.2: 없으면 pc, 그 밖의 값은 거절)", () => {
  it.each([
    [undefined, "pc"],
    ["pc", "pc"],
    ["safari", "safari"],
  ] as const)("%s → %s", (value, expected) => {
    expect(extensionClientOf(value)).toBe(expected);
  });

  it.each([null, "", "PC", "Safari", "chrome", 1, true, {}, ["pc"]])(
    "%j → null",
    (value) => {
      expect(extensionClientOf(value)).toBeNull();
    },
  );

  it("값 목록은 pc·safari 둘이다", () => {
    expect(EXTENSION_CLIENTS).toEqual(["pc", "safari"]);
  });
});

describe("쿠팡 위험 안내 문구 버전 (10.4, B3-50에서 바꿈)", () => {
  // B3-49 때는 "빈 목록·null"을 단언했다. B3-50은 첫 버전을 designer 문구 확정 뒤에 넣으므로(383행 ⑤),
  // 목록이 비었든 아니든 지켜야 할 규칙만 본다. 목록을 넣은 동작은 버전을 주입한 테스트(auto-cart-consent.b3-50.test.ts)가 본다.
  it("지금 버전은 늘 받는 목록 안이고, 목록이 비면 null이다", () => {
    if (AUTO_CART_CONSENT_VERSIONS.length === 0) {
      expect(AUTO_CART_CONSENT_VERSION).toBeNull();
    } else {
      expect(AUTO_CART_CONSENT_VERSIONS).toContain(AUTO_CART_CONSENT_VERSION);
    }
  });

  it("받는 버전은 날짜 글자(YYYY-MM-DD)이고 겹치지 않으며, E2E 시험 버전은 목록에 없다", () => {
    for (const version of AUTO_CART_CONSENT_VERSIONS) {
      expect(version).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(new Set(AUTO_CART_CONSENT_VERSIONS).size).toBe(
      AUTO_CART_CONSENT_VERSIONS.length,
    );
    expect(AUTO_CART_CONSENT_VERSIONS).not.toContain(
      AUTO_CART_CONSENT_E2E_VERSION,
    );
  });
});

describe("autoCartViewOf (10.3 표)", () => {
  it.each([
    // [client, 자동 담기, 동의, 상태]
    ["safari", false, false, "off"],
    ["safari", false, true, "off"],
    ["safari", true, false, "consent_required"],
    ["safari", true, true, "on"],
    ["pc", true, false, "on"], // PC는 동의를 묻지 않는다 (팀 기본값 5)
    ["pc", true, true, "on"],
    ["pc", false, false, "off"],
  ] as const)(
    "%s · 자동 담기 %s · 동의 %s → %s",
    (client, autoCartEnabled, hasCurrentConsent, state) => {
      const view = autoCartViewOf({
        client,
        autoCartEnabled,
        hasCurrentConsent,
        currentVersion: "2026-12-10",
      });
      expect(view.state).toBe(state);
    },
  );

  it("consentVersion: Safari는 받은 지금 버전(없으면 null), PC는 늘 null", () => {
    for (const currentVersion of ["2026-12-10", null]) {
      for (const autoCartEnabled of [true, false]) {
        for (const hasCurrentConsent of [true, false]) {
          const input = { autoCartEnabled, hasCurrentConsent, currentVersion };
          expect(
            autoCartViewOf({ ...input, client: "safari" }).consentVersion,
          ).toBe(currentVersion);
          expect(
            autoCartViewOf({ ...input, client: "pc" }).consentVersion,
          ).toBeNull();
        }
      }
    }
  });
});

function item(
  ingredientId: number,
  coupangProduct: ShoppingItemView["coupangProduct"],
): ShoppingItemView {
  return {
    ingredientId,
    name: `재료${ingredientId}`,
    category: "protein",
    coupangUrl: "https://www.coupang.com/np/search?q=x",
    coupangProduct,
    usages: [],
    haveAtHome: false,
    kind: "quantity",
    unit: "g",
    neededAmount: 1200,
    purchase: { amount: 1200, packs: null },
  };
}

const VIEW: ShoppingListView = {
  weekStart: "2026-12-07",
  today: "2026-12-08",
  period: "current",
  weeksFromToday: 0,
  list: {
    categories: [
      {
        category: "protein",
        items: [
          item(1, {
            url: "https://www.coupang.com/vp/products/1",
            unitAmount: 200,
            fillQuantity: 6,
          }),
          item(2, null),
        ],
      },
      {
        category: "carb",
        items: [
          item(3, {
            url: "https://www.coupang.com/vp/products/3",
            unitAmount: 1,
            fillQuantity: null,
          }),
        ],
      },
      { category: "veg_seasoning", items: [] },
    ],
  },
};

describe("withAutoCartValues (10.3: on이 아니면 fillQuantity만 뺀다)", () => {
  const on: ExtensionAutoCartView = { state: "on", consentVersion: null };

  it("on이면 받은 값 그대로", () => {
    expect(withAutoCartValues(VIEW, on)).toBe(VIEW);
  });

  it.each(["off", "consent_required"] as const)(
    "%s면 모든 품목의 fillQuantity가 null이고, 주소·1개의 양·필요량·나머지는 그대로",
    (state) => {
      const result = withAutoCartValues(VIEW, { state, consentVersion: null });
      const items = result.list?.categories.flatMap((c) => c.items) ?? [];
      expect(items.map((i) => i.coupangProduct?.fillQuantity ?? null)).toEqual([
        null,
        null,
        null,
      ]);
      // fillQuantity 말고는 같다
      const strip = (view: ShoppingListView) =>
        JSON.parse(
          JSON.stringify(view, (key, value) =>
            key === "fillQuantity" ? undefined : value,
          ),
        );
      expect(strip(result)).toEqual(strip(VIEW));
      expect(items[0]?.coupangProduct).toEqual({
        url: "https://www.coupang.com/vp/products/1",
        unitAmount: 200,
        fillQuantity: null,
      });
      // 받은 값은 바꾸지 않는다
      expect(
        VIEW.list?.categories[0]?.items[0]?.coupangProduct?.fillQuantity,
      ).toBe(6);
    },
  );

  it("목록이 없는 주(list null)는 그대로", () => {
    const empty: ShoppingListView = { ...VIEW, list: null };
    expect(
      withAutoCartValues(empty, { state: "off", consentVersion: null }),
    ).toEqual(empty);
  });
});
