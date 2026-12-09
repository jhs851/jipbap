import { fileURLToPath } from "node:url";
import { build } from "vite";

/** 모바일 쿠팡 담기 모듈을 한 파일로 묶는다 (e2e 전에 새로). 확장 빌드(WXT)를 거치지 않는다 */
export const MODULE_BUNDLE = fileURLToPath(
  new URL("../../.output/mobile-cart-e2e/mobile-cart.js", import.meta.url),
);

export default async function buildModule(): Promise<void> {
  await build({
    configFile: false,
    logLevel: "warn",
    build: {
      outDir: fileURLToPath(
        new URL("../../.output/mobile-cart-e2e", import.meta.url),
      ),
      emptyOutDir: true,
      minify: false,
      lib: {
        entry: fileURLToPath(new URL("./page-entry.ts", import.meta.url)),
        formats: ["iife"],
        name: "jipbapMobileCart",
        fileName: () => "mobile-cart.js",
      },
    },
  });
}
