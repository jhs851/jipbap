import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * F2-38 6번 (Q-EXT4): 확장은 쿠팡 화면의 내용(상품 이름, 가격, 무게 글자)을 읽지 않는다. 탭 주소만 쓴다.
 * 쿠팡 문서를 뒤지는 코드는 수량 칸 채우기(F2-39)와 "모두 담기"의 담기 단추·담긴 뒤 확인 문구·묶음 옵션(F2-41) 세 파일에만 둔다.
 * 우리 목록 안(그림자 DOM)을 찾는 것은 ref로 한다.
 */
const ROOT = join(import.meta.dirname, "..");
const ALLOWED = new Set([
  "src/content/fill-quantity.ts",
  "src/content/add-to-cart.ts",
  "src/content/bundle-option.ts",
  // 확장의 작은 창(팝업) 자기 문서. 쿠팡 페이지가 아니다
  "entrypoints/popup/main.tsx",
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
  const files = ["src", "entrypoints"]
    .flatMap((dir) => sourceFiles(join(ROOT, dir)))
    .filter((file) => !ALLOWED.has(relative(ROOT, file)));

  it.each(FORBIDDEN.map((pattern) => [String(pattern), pattern] as const))(
    "%s 없음",
    (_, pattern) => {
      expect(
        files.filter((file) => pattern.test(readFileSync(file, "utf8"))),
      ).toEqual([]);
    },
  );
});
