import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { CART_BUTTON_TEXT } from "./content/add-to-cart.ts";

/**
 * 확장이 쿠팡 페이지를 누르는 것은 "모두 담기" 안의 두 가지뿐이다 (F2-29 2번, F2-39 2번, F2-41 4번, decisions.md "모두 담기"·"묶음 옵션" 행).
 * - "장바구니 담기" 단추: src/content/add-to-cart.ts의 pressCartButton. 글자가 정확히 "장바구니 담기"인 단추 하나.
 * - "n개" 묶음 옵션: src/content/bundle-option.ts의 pressBundleOption. 이름이 정확히 "{n}개"인 옵션 하나.
 * - 둘을 부르는 곳은 "모두 담기"의 한 품목(src/content/cart-step.ts)뿐이다. 품목 하나를 눌러 여는 동작은 누르지 않는다.
 * - cart-step.ts는 누르기 직전에 수량과 묶음 옵션을 다시 읽고, 멈추기를 눌렀는지 묻는다.
 * "바로 구매"·결제·중량 탭·쿠폰·수량 +/−·"장바구니 가기"·"장바구니 바로가기"·×를 누르는 코드는 없다.
 * 우리 목록 안의 단추는 React의 onClick(사람이 누를 때 불림)이라 여기 걸리지 않는다.
 */
const ROOT = join(import.meta.dirname, "..");
const ADD_TO_CART = "src/content/add-to-cart.ts";
const BUNDLE_OPTION = "src/content/bundle-option.ts";
/** 누르는 함수와 그 파일 */
const PRESSERS = [
  [ADD_TO_CART, "pressCartButton"],
  [BUNDLE_OPTION, "pressBundleOption"],
] as const;
const CART_STEP = "src/content/cart-step.ts";
const FORBIDDEN = [
  /\.click\(/,
  /new\s+(Mouse|Pointer)Event/,
  /dispatchEvent\([^)]*["'`](click|mousedown|mouseup|pointerdown|pointerup)["'`]/,
  /\.submit\(/,
  /requestSubmit\(/,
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

const files = ["src", "entrypoints"].flatMap((dir) =>
  sourceFiles(join(ROOT, dir)),
);

function source(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

/** 함수 선언부터 그 함수의 닫는 줄까지 */
function functionBody(text: string, name: string): string {
  const start = text.search(new RegExp(`(export )?function ${name}\\(`));
  const body = text.slice(start);
  return body.slice(0, body.indexOf("\n}\n"));
}

/** 주석을 뺀 코드 (설명에 적힌 단추 이름이 걸리지 않게) */
function code(path: string): string {
  return source(path)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

describe("쿠팡 페이지를 누르는 코드는 모두 담기의 장바구니 담기와 묶음 옵션뿐이다", () => {
  it("살펴볼 파일이 있다", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it.each(FORBIDDEN.map((pattern) => [String(pattern), pattern] as const))(
    "add-to-cart.ts·bundle-option.ts 밖에는 %s 없음",
    (_, pattern) => {
      const hits = files
        .filter(
          (file) =>
            relative(ROOT, file) !== ADD_TO_CART &&
            relative(ROOT, file) !== BUNDLE_OPTION,
        )
        .filter((file) => pattern.test(readFileSync(file, "utf8")));
      expect(hits).toEqual([]);
    },
  );

  it("add-to-cart.ts의 누르기는 pressCartButton 안의 click() 한 번뿐이고, 다른 누르기 흉내는 없다", () => {
    const text = code(ADD_TO_CART);
    expect(text.match(/\.click\(/g)).toHaveLength(1);
    expect(functionBody(text, "pressCartButton")).toMatch(
      /found\.button\.click\(\)/,
    );
    for (const pattern of FORBIDDEN.slice(1)) expect(text).not.toMatch(pattern);
  });

  it("bundle-option.ts의 누르기는 사람과 같은 이벤트 차례를 보내는 pressLikeUser 한 곳뿐이고, pressBundleOption만 부른다", () => {
    const text = code(BUNDLE_OPTION);
    expect(text).not.toMatch(/\.click\(/);
    expect(text.match(/dispatchEvent\(/g)).toHaveLength(1);
    expect(functionBody(text, "pressLikeUser")).toMatch(/dispatchEvent\(/);
    expect(text.match(/pressLikeUser\(/g)).toHaveLength(2); // 선언 + pressBundleOption 안
    expect(functionBody(text, "pressBundleOption")).toMatch(/pressLikeUser\(/);
    for (const pattern of [/\.submit\(/, /requestSubmit\(/])
      expect(text).not.toMatch(pattern);
  });

  it('찾는 단추는 글자가 정확히 "장바구니 담기"인 button이다', () => {
    expect(CART_BUTTON_TEXT).toBe("장바구니 담기");
    expect(code(ADD_TO_CART)).toMatch(
      /querySelectorAll\("button"\)[\s\S]*textContent\?\.trim\(\) === CART_BUTTON_TEXT/,
    );
  });

  it.each(PRESSERS)("%s의 %s를 부르는 곳은 cart-step.ts 하나다", (file, fn) => {
    const callers = files
      .map((path) => relative(ROOT, path))
      .filter((path) => path !== file)
      .filter((path) => new RegExp(`${fn}\\(`).test(code(path)));
    expect(callers).toEqual([CART_STEP]);
  });

  it('묶음 옵션은 이름이 "{k}{단위}"로 끝나는 것만 고른다 (중량 탭·가격은 보지 않는다)', () => {
    expect(code(BUNDLE_OPTION)).toContain("(\\\\d+)${unit}$");
    expect(code(BUNDLE_OPTION)).not.toMatch(/option-price/);
  });

  it("cart-step.ts는 담기를 누르기 전에 수량과 묶음 옵션을 다시 읽고 멈추기를 묻는다", () => {
    const text = code(CART_STEP);
    const press = text.indexOf("pressCartButton(");
    const reread = text.lastIndexOf("findQuantityInput(", press);
    expect(reread).toBeGreaterThan(-1);
    expect(text.lastIndexOf("isBundleSelected(", press)).toBeGreaterThan(
      reread,
    );
    expect(text.lastIndexOf("beginClick(", press)).toBeGreaterThan(
      text.lastIndexOf("isBundleSelected(", press),
    );
  });
});
