# 웹뷰 주입 순수 모듈 (`extension/`)

앱 웹뷰의 쿠팡 "모두 담기"·상품 저장이 쿠팡 상품 화면에 주입하는 코드다 (`docs/stack-v2.md` E.14.12·E.15).
PC Chrome 확장(WXT·React)은 F3-45로 지웠다 (decisions 390행 ②, `docs/stack-v2.md` E.16). 폴더·패키지 이름은 표준 검사·CI가 가리켜 그대로 둔다.

- 저장소 루트의 pnpm workspace 패키지다. 루트의 `pnpm check`는 이 폴더를 보지 않는다 (루트 `tsconfig.json`·`biome.json`·`vitest.config.ts`에서 제외). 표준 검사(`scripts/clean-check`)가 extension tsc·biome·vitest를 따로 돈다.
- 쿠팡 화면을 읽고 누르는 범위는 `src/no-page-reading.test.ts`·`src/no-page-clicks.test.ts`가 지킨다.

## 명령

| 명령 | 하는 일 |
|---|---|
| `pnpm --filter extension check` | 타입 검사(TypeScript 7) + 린트(Biome, `extension/biome.json`) + 단위 테스트(Vitest) |
| `pnpm --filter extension e2e:mobile` | 가짜 모바일 쿠팡 페이지 Playwright (두 폭: Duo 접은 466×678, 편 951×669). 서버·DB가 필요 없다. 처음 한 번 `pnpm exec playwright install chromium` |
| `pnpm --filter extension webview:inject` | 앱 웹뷰 주입 생성 파일(`mobile/src/coupang-webview/generated/`)을 다시 쓴다. 순수 모듈이나 `src/webview/`를 고치면 돌리고 같은 커밋에 넣는다. 같은지는 `src/webview/build-inject.test.ts`가 본다 |

## 폴더

| 경로 | 무엇 |
|---|---|
| `src/mobile-cart/` | 모바일 쿠팡 한 품목 담기(`mobile-cart-step.ts`)와 보이는 수량 칸·크기 탭·덮개 X·상품 이름·품절 읽기. 확장·웹뷰 API를 부르지 않는 순수 모듈 (`pure-module.test.ts`) |
| `src/content/add-to-cart.ts` | "장바구니 담기" 단추 찾기·누르기와 담긴 뒤 확인 문구 읽기 |
| `src/content/bundle-option.ts` | "n개" 묶음 옵션 찾기·누르기·다시 읽기 |
| `src/content/unit-amount.ts` | "1개에 든 양" 칸 검사. 앱 웹뷰 저장(`mobile/src/coupang-webview/use-coupang-save.ts`)이 가져다 쓴다 |
| `src/cart-targets.ts`, `src/cart-timing.ts` | 담을 대상·묶음 계산, 기다림 값 (근거 `docs/stack-v2.md` E.11) |
| `src/webview/` | 주입 입구(담기·저장), 앱 ↔ 주입 코드 메시지, 상품 화면 주소 가드, 주입 파일 만들기(`build-inject.ts`) |
| `e2e/mobile-cart/` | 가짜 페이지 e2e. `https://www.coupang.com/**`는 전부 가짜 페이지로 돌려준다 — **진짜 쿠팡에는 요청을 보내지 않는다** |
| `e2e/fixtures/` | 웹뷰 e2e가 같이 쓰는 PC 모양 가짜 상품 화면(묶음 옵션 9010·9027 등) |
