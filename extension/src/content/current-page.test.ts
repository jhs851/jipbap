import { describe, expect, it } from "vitest";
import {
  currentPageIsProduct,
  currentPageIsSavedProduct,
} from "./current-page.ts";

const SAVED =
  "https://www.coupang.com/vp/products/7335597976?itemId=18803396809&vendorItemId=85944620455";

describe("design-v2 20.6: 지금 탭이 상품 화면인지, 저장한 상품인지 (탭 주소만)", () => {
  it("상품 화면", () => {
    expect(currentPageIsProduct("https://www.coupang.com/vp/products/1")).toBe(
      true,
    );
    expect(currentPageIsProduct("https://www.coupang.com/np/search?q=x")).toBe(
      false,
    );
    expect(currentPageIsProduct("https://www.coupang.com/")).toBe(false);
  });

  it("추적 값이 붙어도 같은 상품이면 저장한 상품이다. 옵션이 다르면 다른 상품", () => {
    expect(
      currentPageIsSavedProduct(`${SAVED}&rank=2&sourceType=srp`, SAVED),
    ).toBe(true);
    expect(
      currentPageIsSavedProduct(
        "https://www.coupang.com/vp/products/7335597976?itemId=1&vendorItemId=2",
        SAVED,
      ),
    ).toBe(false);
    expect(
      currentPageIsSavedProduct("https://www.coupang.com/np/search?q=x", SAVED),
    ).toBe(false);
  });
});
