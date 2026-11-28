import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// B-05 5번: 1800, 165 같은 기준 숫자가 생성·판정 로직 안에 고정값으로 들어 있지 않다.
// (설정 시드 db/seed/settings.ts와 테스트 픽스처만 예외다.)
// domain/과 data/의 코드를 직접 읽어 그 숫자가 없는지 본다. 주석은 설명에 숫자를 쓰므로 빼고 본다.

function listCodeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "testing" ? [] : listCodeFiles(path);
    }
    const isCode =
      entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts");
    return isCode ? [path] : [];
  });
}

function codeWithoutComments(path: string): string {
  return readFileSync(path, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");
}

const files = ["domain", "data"].flatMap((dir) =>
  listCodeFiles(resolve(process.cwd(), dir)),
);

describe("B-05 5번: 기준 숫자를 로직에 고정값으로 두지 않는다", () => {
  it("검사할 파일을 찾았다 (생성, 판정, 교체 후보, 설정 저장이 들어 있다)", () => {
    const names = files.map((path) => path.split("/").slice(-2).join("/"));
    expect(names).toEqual(
      expect.arrayContaining([
        "domain/generate-week-plan.ts",
        "domain/day-verdict.ts",
        "domain/day-options.ts",
        "domain/swap-candidates.ts",
        "data/settings.ts",
      ]),
    );
  });

  it("domain/과 data/의 코드에 1800과 165가 숫자로 적혀 있지 않다", () => {
    for (const path of files) {
      expect(codeWithoutComments(path), path).not.toMatch(
        /(?<![\d.])(1[_,]?800|165)(?![\d.])/,
      );
    }
  });

  it("기본값은 설정 시드에만 있다", () => {
    const seed = readFileSync(
      resolve(process.cwd(), "db/seed/settings.ts"),
      "utf8",
    );
    expect(seed).toMatch(/dailyKcal: 1800/);
    expect(seed).toMatch(/dailyProteinG: 165/);
  });
});
