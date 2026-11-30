import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * F2-29 2번: 확장은 쿠팡 페이지의 버튼을 누르지 않는다 ("장바구니 담기"·"바로 구매"·결제, v2-Q4).
 * 확장 코드(테스트 빼고)에 누르기를 흉내 내는 코드가 없는지 글자로 지킨다.
 * 우리 목록 안의 단추는 React의 onClick(사람이 누를 때 불림)이라 여기 걸리지 않는다.
 */
const ROOTS = ["src", "entrypoints"].map((dir) =>
  join(import.meta.dirname, "..", dir),
);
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

describe("F2-29 2번: 쿠팡 페이지의 버튼을 누르는 코드가 없다", () => {
  const files = ROOTS.flatMap(sourceFiles);

  it("살펴볼 파일이 있다", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it.each(FORBIDDEN.map((pattern) => [String(pattern), pattern] as const))(
    "%s 없음",
    (_, pattern) => {
      const hits = files.filter((file) =>
        pattern.test(readFileSync(file, "utf8")),
      );
      expect(hits).toEqual([]);
    },
  );
});
