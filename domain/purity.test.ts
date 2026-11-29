import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// B-06 7번: 식단 생성 함수의 테스트는 DB·네트워크 없이 돈다.
// domain/의 코드가 domain/ 밖을 import하지 않으면 DB에도 네트워크에도 닿을 길이 없다.
// 그래서 파일을 직접 읽어 import 경로를 검사한다.

const DOMAIN_DIR = resolve(process.cwd(), "domain");

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) return listFiles(path);
    return entry.name.endsWith(".ts") ? [path] : [];
  });
}

function importsOf(path: string): string[] {
  const source = readFileSync(path, "utf8");
  return [...source.matchAll(/\bfrom\s+"([^"]+)"/g)].map((match) => match[1]);
}

/** domain/의 테스트가 가져다 쓸 수 있는 시드 파일. 값만 담고 DB에 접속하지 않는다 (아래에서 검사한다). */
const SEED_VALUE_FILES = [
  "../../db/seed/recipes.ts",
  "../../db/seed/ingredients.ts",
];

const allFiles = listFiles(DOMAIN_DIR);
const sourceFiles = allFiles.filter(
  (path) => !path.endsWith(".test.ts") && !path.includes("/testing/"),
);
const testFiles = allFiles.filter(
  (path) => path.endsWith(".test.ts") || path.includes("/testing/"),
);

describe("B-06 7번: domain/은 DB·네트워크 없이 돈다", () => {
  it("검사할 파일을 찾았다", () => {
    expect(sourceFiles.length).toBeGreaterThan(5);
    expect(testFiles.length).toBeGreaterThan(5);
  });

  it("R1: 앱이 import type하는 API 응답 타입 파일(domain/api-responses.ts)도 이 검사 대상이다 (docs/stack-v2.md F.9)", () => {
    expect(sourceFiles).toContain(resolve(DOMAIN_DIR, "api-responses.ts"));
  });

  it("domain/의 코드는 같은 폴더의 파일과 zod만 import한다 (db/, node: 모듈, 그 밖의 패키지 없음)", () => {
    // zod는 입력 검증 라이브러리다 (docs/stack.md 3.7). 의존성이 없고 브라우저에서도 돈다.
    for (const path of sourceFiles) {
      for (const specifier of importsOf(path)) {
        expect(specifier, path).toMatch(/^(\.\/[a-z0-9-]+\.ts|zod)$/);
      }
    }
  });

  it("domain/의 테스트는 domain/, vitest, 파일 읽기, 값만 담은 시드 파일(레시피, 재료)만 import한다", () => {
    const allowed = [
      /^\.\.?\/[a-z0-9-./]+\.ts$/,
      /^vitest$/,
      /^node:(fs|path)$/,
      /^\.\.\/\.\.\/db\/seed\/(recipes|ingredients)\.ts$/,
    ];
    for (const path of testFiles) {
      for (const specifier of importsOf(path)) {
        expect(
          allowed.some((pattern) => pattern.test(specifier)),
          `${path}: "${specifier}"`,
        ).toBe(true);
        if (specifier.includes("/db/")) {
          expect(SEED_VALUE_FILES, path).toContain(specifier);
        }
      }
    }
  });

  it("시드 파일(db/seed/recipes.ts, db/seed/ingredients.ts)은 DB 연결을 import하지 않는다", () => {
    expect(importsOf(resolve(process.cwd(), "db/seed/recipes.ts"))).toEqual([
      "../../domain/recipe.ts",
    ]);
    expect(importsOf(resolve(process.cwd(), "db/seed/ingredients.ts"))).toEqual(
      ["../../domain/ingredient.ts"],
    );
  });

  it("domain/의 코드는 Math.random, Date.now, 인자 없는 new Date()를 쓰지 않는다 (같은 입력이면 같은 결과)", () => {
    for (const path of sourceFiles) {
      // 주석에는 "Math.random()을 쓰지 않는다" 같은 설명이 있으므로 주석을 빼고 본다.
      const code = readFileSync(path, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      expect(code, path).not.toMatch(/Math\.random|Date\.now|new Date\(\s*\)/);
    }
  });
});
