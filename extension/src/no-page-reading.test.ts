import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * F2-38 6번 (Q-EXT4): 확장은 쿠팡 화면의 내용(가격, 무게 글자)을 읽지 않는다. 탭 주소만 쓴다.
 * 쿠팡 문서를 뒤지는 코드는 "모두 담기"의 담기 단추·담긴 뒤 확인 문구·묶음 옵션(F2-41) 두 파일(PC 수량 칸 채우기 F2-39는 F3-45로 지움),
 * 모바일 쿠팡의 보이는 수량 칸·크기 탭·덮개 X(src/mobile-cart/, F3-40 8·10번, F3-44 12번)와
 * 상품 이름(src/mobile-cart/product-name.ts, F3-50 7번 — "모두 담기"의 한 품목 확인과 상품 저장 때만, 화면의 h1 하나),
 * 품절 화면 읽기(src/mobile-cart/sold-out.ts, 2026-12-11 — 담기·구매·"재입고 알림신청" 단추 글자만)에만 둔다.
 * 크기 탭은 decisions 371행 범위(첫째 단계 탭의 이름·골라짐)만 읽는다. 424행(F3-62)으로 옵션 표의 크기 줄("{크기} × 1개")의
 * 이름·골라짐 읽기(src/mobile-cart/size-row.ts)를 더한다. 가격·리뷰·재고는 읽지 않는다(no-page-clicks.test.ts).
 * 우리 목록 안(그림자 DOM)을 찾는 것은 ref로 한다.
 */
const ROOT = join(import.meta.dirname, "..");
const ALLOWED = new Set([
  "src/content/add-to-cart.ts",
  "src/content/bundle-option.ts",
  "src/mobile-cart/visible-quantity.ts",
  "src/mobile-cart/size-tab.ts",
  "src/mobile-cart/size-row.ts",
  "src/mobile-cart/close-app-banner.ts",
  "src/mobile-cart/product-name.ts",
  "src/mobile-cart/sold-out.ts",
]);
const FORBIDDEN = [
  /document\.querySelector/,
  /document\.getElement/,
  /document\.title/,
  /document\.forms/,
  /\.innerText/,
  /document\.body\.(textContent|innerHTML)/,
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)
      ? [path]
      : [];
  });
}

describe("F2-38 6번: 쿠팡 화면 내용을 읽는 코드가 없다 (수량 칸 채우기·담기 파일 빼고)", () => {
  const files = sourceFiles(join(ROOT, "src")).filter(
    (file) => !ALLOWED.has(relative(ROOT, file)),
  );

  it.each(FORBIDDEN.map((pattern) => [String(pattern), pattern] as const))(
    "%s 없음",
    (_, pattern) => {
      expect(
        files.filter((file) => pattern.test(readFileSync(file, "utf8"))),
      ).toEqual([]);
    },
  );
});
