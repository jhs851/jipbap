# 쿠팡 PC Chrome 확장 (`extension/`)

쿠팡 PC 화면 오른쪽에 이번 주 집밥 장보기 목록을 끼워 넣는다. 확장은 목록을 보여 주기만 하고, "장바구니 담기"는 사람이 누른다 (v2 Q4).

- 스택과 이유: `docs/stack-v2.md` "쿠팡 확장 절" (F2-27, 컨펌 2026-11-30). 화면: `docs/design-v2.md` 20장 (D2-14).
- 저장소 루트의 pnpm workspace 패키지다. 루트의 `pnpm check`·`pnpm e2e`는 이 폴더를 보지 않는다 (루트 `tsconfig.json`·`biome.json`·`vitest.config.ts`에서 제외).
- WXT 0.21.5 + React 19. 서버 주소는 빌드 모드마다 `wxt.config.ts` 한 곳에서 정한다 (운영 `https://jipbap.vercel.app`, 개발 `http://localhost:3000`, E2E `http://127.0.0.1:3100`). 비밀 값은 없다.

## 설치 (심바 PC, 개발자 모드)

1. 저장소 루트에서 `pnpm install`
2. `pnpm --filter extension build` → `extension/.output/chrome-mv3/` 가 생긴다
3. Chrome에서 `chrome://extensions` 를 열고 오른쪽 위 **개발자 모드**를 켠다
4. **압축해제된 확장 프로그램 로드**를 누르고 `extension/.output/chrome-mv3` 폴더를 고른다
5. 도구 막대의 퍼즐 아이콘에서 **집밥 장보기**를 고정한다
6. `https://www.coupang.com/` 을 열면 창 오른쪽에 **장보기** 손잡이가 보인다. 누르면 목록이 펼쳐진다 (도구 막대 아이콘으로도 펴고 접는다)

업데이트: 자동 갱신은 없다. `git pull` → 2번 → `chrome://extensions`의 집밥 장보기 카드에서 다시 로드(↻) → 열려 있는 쿠팡 탭을 새로고침한다.
설치하기 전에 열어 둔 쿠팡 탭에는 목록이 붙지 않는다. 새로고침하면 붙는다.

## 명령

| 명령 | 하는 일 |
|---|---|
| `pnpm --filter extension build` | 운영 빌드 (심바가 설치하는 것) |
| `pnpm --filter extension dev` | 개발 빌드를 고칠 때마다 다시 만든다 (`.output/chrome-mv3-dev`, 서버는 로컬 `pnpm dev`). 정식 Chrome은 Chrome 137부터 자동 열기가 안 되어 손으로 로드하고, 고친 뒤 쿠팡 탭에서 Option+R로 다시 불러온다 |
| `pnpm --filter extension check` | 타입 검사(TypeScript 7) + 린트(Biome, `extension/biome.json`) + 단위 테스트(Vitest, WXT 가짜 브라우저) |
| `pnpm --filter extension e2e` | Playwright E2E. 공용 테스트 잠금을 잡고 돈다 (웹 E2E·Maestro와 같은 잠금, 포트 3100·54329) |

## E2E (Q-EXT7)

- 확장을 E2E 모드(`pnpm build:e2e`, 서버 127.0.0.1:3100)로 새로 빌드해 Playwright가 받은 Chromium(`channel: "chromium"`)에 띄운다. 처음 한 번 `pnpm exec playwright install chromium`이 필요하다 (헤드리스 셸만으로는 확장이 뜨지 않는다).
- 쿠팡 주소(`https://www.coupang.com/**`)는 `context.route`로 `e2e/fixtures/`의 가짜 페이지를 돌려준다. **진짜 쿠팡에는 요청을 보내지 않는다.** 가짜 페이지는 쿠팡 화면을 베끼지 않은 빈 페이지다.
- 서버와 DB는 웹 E2E와 같다 (`docs/api-v2.md` 7.2): `pnpm e2e:db`(PGlite) + `pnpm build && pnpm start --port 3100`, 오늘은 2026-12-06(일).
- E2E 빌드만 그림자 DOM이 열려 있다 (Playwright가 안을 찾을 수 있게). 운영·개발 빌드는 닫혀 있다 (`src/content/shadow-mode.ts`).
- 가짜 페이지로는 쿠팡의 진짜 화면과의 겹침·스타일 충돌을 알 수 없다. 그것은 심바 PC 확인 기록으로 본다 (`docs/design-v2.md` 20.12).

## 폴더

| 경로 | 무엇 |
|---|---|
| `entrypoints/background.ts` | 서비스 워커. 서버 호출은 여기서만 한다 (콘텐츠 스크립트는 쿠팡 출처라 우리 API를 읽지 못한다) |
| `entrypoints/coupang.content/` | 쿠팡 페이지에 `<jipbap-shopping>` 하나를 붙이고 닫힌 그림자 DOM에 목록을 그린다 |
| `entrypoints/popup/` | 도구 막대 아이콘의 작은 창 (목록이 붙지 않은 탭에서만) |
| `src/messages.ts` | 콘텐츠 스크립트·팝업 ↔ 서비스 워커 메시지와 검사 |
| `src/background/` | API 호출, Q51 주 고르기, `storage.session` 기억, 탭 아이콘 상태 |
| `src/content/` | 목록 화면(React)과 그 CSS, 끼워 넣기 지키기 |
| `src/ui/tokens.css` | 토큰 (`docs/design-v2.md` 20.11, 이름은 `--jipbap-`) |
| `src/coupang-pages.ts` | 쿠팡 주소로 화면 종류 가르기. **숨길 화면(결제·로그인) 목록은 비어 있다** (심바 PC 확인 대기) |
| `src/content/fill-quantity.ts` | 쿠팡 수량 칸 채우기(F2-39). 쿠팡 문서를 뒤지는 코드는 이 파일에만 있다. **진짜 쿠팡의 수량 칸 선택자(`QUANTITY_INPUT_SELECTORS`)는 비어 있다** (심바 PC 확인 대기). 비어 있는 동안에는 늘 "수량 칸을 찾지 못했습니다" 알림이 나온다 |
