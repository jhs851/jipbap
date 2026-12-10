import { describe, expect, it } from "vitest";
import {
  AUTO_CART_CONSENT_E2E_VERSION,
  AUTO_CART_CONSENT_VERSION,
  AUTO_CART_CONSENT_VERSIONS,
} from "./auto-cart-consent-versions.ts";

// 묶음 라 B3-49 (docs/api-v3.md 10.3·10.4): 쿠팡 위험 안내 문구 버전.
// 확장 토큰의 client 값(extensionClientOf)과 확장에게 채울 수량을 빼던 withAutoCartValues의 테스트는
// 라-4(B3-53)로 그 코드와 함께 지웠다. 앱의 상태 표는 auto-cart-consent.b3-54.test.ts가 본다.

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
