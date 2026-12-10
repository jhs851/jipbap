/**
 * 앱 웹뷰 주입 파일 만들기 (F3-46 2번, docs/stack-v2.md E.15.3 "주입 파일 만드는 법").
 *
 * 순수 모듈(`src/mobile-cart/`)과 그것이 쓰는 PC 모듈을 **고치지 않고** Vite 라이브러리 묶기(IIFE, 전역 이름 없음)로 한 파일로 묶고,
 * 맨 앞에 주소 가드(product-page.ts)를 붙인다. 결과는 `mobile/src/coupang-webview/generated/`에 문자열 상수로 커밋한다
 * (`pnpm --filter extension webview:inject`). 커밋된 파일이 지금 순수 모듈에서 다시 만든 것과 한 글자도 다르지 않은지는
 * `build-inject.test.ts`가 표준 검사(확장 vitest)에서 본다(F3-54 ⓕ).
 */
import { fileURLToPath } from "node:url";
import { build, type Rollup } from "vite";
import { PRODUCT_PAGE_PATTERN, SEARCH_PAGE_PATTERN } from "./product-page.ts";

export type InjectKind = "cart" | "save";

const ENTRIES: Record<InjectKind, string> = {
  cart: fileURLToPath(new URL("./cart-entry.ts", import.meta.url)),
  save: fileURLToPath(new URL("./save-entry.ts", import.meta.url)),
};

/** 생성 파일 경로 (저장소 기준) */
export const GENERATED_PATHS: Record<InjectKind, string> = {
  cart: fileURLToPath(
    new URL(
      "../../../mobile/src/coupang-webview/generated/cart-inject.ts",
      import.meta.url,
    ),
  ),
  save: fileURLToPath(
    new URL(
      "../../../mobile/src/coupang-webview/generated/save-inject.ts",
      import.meta.url,
    ),
  ),
};

const CONSTANT_NAMES: Record<InjectKind, string> = {
  cart: "CART_INJECT_SOURCE",
  save: "SAVE_INJECT_SOURCE",
};

/** 주소 가드가 지나게 하는 화면. 담기는 상품 화면만, 저장은 상품 화면과 검색 화면(덮개 X 닫기만, E.15.18) */
const GUARD_PATTERNS: Record<InjectKind, readonly RegExp[]> = {
  cart: [PRODUCT_PAGE_PATTERN],
  save: [PRODUCT_PAGE_PATTERN, SEARCH_PAGE_PATTERN],
};

function guardPrefix(patterns: readonly RegExp[]): string {
  const misses = patterns
    .map((pattern) => `!${pattern.toString()}.test(location.href)`)
    .join(" && ");
  return `(function () {\n  if (${misses}) return;\n`;
}

/** 주입 파일의 첫 실행문. 이보다 앞에 도는 것이 없다(F3-46 3번 "가드보다 앞에 다른 실행문이 없음") */
export const GUARD_PREFIXES: Record<InjectKind, string> = {
  cart: guardPrefix(GUARD_PATTERNS.cart),
  save: guardPrefix(GUARD_PATTERNS.save),
};

async function bundle(kind: InjectKind): Promise<string> {
  const output = (await build({
    configFile: false,
    // 묶음 안 주석의 경로가 부르는 폴더와 상관없이 같게 (생성 파일 같음 검사)
    root: fileURLToPath(new URL("../..", import.meta.url)),
    logLevel: "warn",
    build: {
      write: false,
      minify: false,
      target: "safari16",
      lib: {
        entry: ENTRIES[kind],
        formats: ["iife"],
        name: "unused",
        fileName: () => `${kind}.js`,
      },
    },
  })) as Rollup.RollupOutput[] | Rollup.RollupOutput;
  const outputs = Array.isArray(output) ? output : [output];
  const chunk = outputs
    .flatMap((result) => result.output)
    .find((file): file is Rollup.OutputChunk => file.type === "chunk");
  if (chunk === undefined) throw new Error(`${kind} 묶음이 비었습니다`);
  return chunk.code;
}

/** 주입할 소스 한 덩어리 (가드 + 묶음) */
export async function buildInjectSource(kind: InjectKind): Promise<string> {
  const code = await bundle(kind);
  return `${GUARD_PREFIXES[kind]}${code.trimEnd()}\n})();\n`;
}

/** 앱에 커밋하는 생성 파일 전체 */
export async function buildGeneratedFile(kind: InjectKind): Promise<string> {
  const source = await buildInjectSource(kind);
  return [
    "// 생성 파일 — 고치지 마세요. extension/src/webview/build-inject.ts가 순수 모듈에서 만든다",
    "// (`pnpm --filter extension webview:inject`, F3-46 2번). 같은지는 extension/src/webview/build-inject.test.ts가 본다.",
    `export const ${CONSTANT_NAMES[kind]} = ${JSON.stringify(source)};`,
    "",
  ].join("\n");
}
