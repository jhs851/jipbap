import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * decisions 391행 ①: 모바일 쿠팡을 읽고 누르는 코드는 운반 층(Safari 확장 메시지·storage·sendNativeMessage, 앱 웹뷰 postMessage)과
 * 분리된 순수 모듈이다. 이 폴더와 이 폴더가 (타입이 아니게) 가져오는 파일 전부에 확장·웹뷰 API, React, WXT가 없어야
 * Safari 콘텐츠 스크립트와 웹뷰 주입 스크립트(한 파일로 묶음) 양쪽에서 그대로 쓸 수 있다.
 */
const EXTENSION = resolve(import.meta.dirname, "../..");
const REPO = resolve(EXTENSION, "..");
const HERE = import.meta.dirname;

const TRANSPORT = [
  /\bbrowser\./,
  /\bchrome\./,
  /sendNativeMessage/,
  /postMessage/,
  /webkit\.messageHandlers/,
  /ReactNativeWebView/,
  /from\s+["'](?:#imports|wxt[^"']*|react[^"']*|@wxt-dev[^"']*)["']/,
  /localStorage|sessionStorage|indexedDB/,
  /\bfetch\(/,
];

function moduleFiles(): string[] {
  return readdirSync(HERE)
    .filter((name) => /\.ts$/.test(name) && !/\.test\.ts$/.test(name))
    .map((name) => join(HERE, name));
}

/** 주석을 뺀 코드 */
function code(path: string): string {
  return readFileSync(path, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

/** 타입이 아닌 상대 import 경로들 (import type은 빌드에서 지워진다) */
function valueImports(path: string): string[] {
  const text = code(path);
  return Array.from(
    text.matchAll(/^import\s+(?!type\s)[\s\S]*?from\s+["'](\.[^"']+)["'];/gm),
  ).map((match) => resolve(dirname(path), match[1] ?? ""));
}

/** 이 폴더에서 시작해 타입이 아니게 닿는 모든 파일 */
function reachable(): string[] {
  const seen = new Set<string>();
  const queue = moduleFiles();
  while (queue.length > 0) {
    const file = queue.pop();
    if (file === undefined || seen.has(file)) continue;
    seen.add(file);
    queue.push(...valueImports(file));
  }
  return Array.from(seen).sort();
}

describe("모바일 쿠팡 담기 모듈은 운반 층과 분리돼 있다 (391행 ①)", () => {
  const files = reachable();

  it("닿는 파일은 이 폴더·PC와 같이 쓰는 쿠팡 화면 파일·시간·domain의 크기 계획과 상품 이름 맞추기(F3-50, 서버와 같은 규칙)뿐이다", () => {
    const outside = files
      .map((file) => relative(REPO, file))
      .filter((file) => !file.startsWith("extension/src/mobile-cart/"));
    expect(outside).toEqual([
      "domain/coupang-product.ts",
      "domain/ingredient.ts",
      "domain/size-plan.ts",
      "extension/src/cart-timing.ts",
      "extension/src/content/add-to-cart.ts",
      "extension/src/content/bundle-option.ts",
    ]);
  });

  it.each(TRANSPORT.map((pattern) => [String(pattern), pattern] as const))(
    "닿는 파일 어디에도 %s 없음",
    (_, pattern) => {
      expect(files.filter((file) => pattern.test(code(file)))).toEqual([]);
    },
  );

  it("확장 폴더 밖 파일 중 닿는 것은 domain/ 순수 함수뿐이다", () => {
    expect(
      files.filter(
        (file) =>
          !file.startsWith(EXTENSION) && !file.startsWith(join(REPO, "domain")),
      ),
    ).toEqual([]);
  });
});
