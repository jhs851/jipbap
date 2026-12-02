# QA 보고서 (v3)

v3 묶음별 qa 검증 결과. 절마다 티켓 하나다.

## QA3-01 두 계정으로 전체 섞임 확인 (계정 묶음 끝)

- 작성: qa, 2026-12-02(수)
- 대상: 커밋 `7db2eb2` (main, push 끝남). 깨끗한 worktree(`scripts/clean-check/check.ts --keep`)에서 설치·빌드한 것으로 확인했다. 작업 트리의 코드는 쓰지 않았다.
- 환경: macOS(Intel iMac), Node 26.13.1. 서버는 그 worktree의 `next build` 결과를 `next start`(127.0.0.1:3100)로, DB는 E2E용 로컬 DB(PGlite 127.0.0.1:54329, 띄울 때마다 빈 DB)로 띄웠다. 서버 환경 변수는 `db/e2e/server-env.ts`의 `readE2eServerEnv` 값 + `E2E_TODAY` + `E2E_AI_SCRIPT`(가짜 AI) + 로컬 전용 `CRON_SECRET`만 넣었다(`env -i`). **운영·개발 Supabase, 운영 계정, 운영 비밀값은 읽지도 쓰지도 않았다.** 실제 Claude 호출도 하지 않았다(`ANTHROPIC_API_KEY` 없음).
- 기기: iPhone SE (3rd generation) iOS 26.3 시뮬레이터, 밝은 화면·기본 글자. 앱은 EAS 시뮬레이터 빌드 `~/jipbap-sim-app/2026-12-01/app.app`에 `7db2eb2`의 JS 번들을 끼운 것(`mobile/scripts/maestro.sh`의 build_app과 같은 방법).
- 계정: X = E2E 계정 `e2e@example.com`(승인됨·관리자·AI 켜짐·자동 담기 켜짐, 심바 역할), Y = 이메일 신청 후 X가 승인한 `qa-y@example.com`(AI 꺼짐·자동 담기 꺼짐), Z = 이메일 신청만 한 `qa-z@example.com`(승인 대기). 셋 다 E2E DB 안에만 있다.
- 시뮬레이터 시간 줄이기 규칙: Maestro 전체 흐름은 돌리지 않았다. 시뮬레이터는 "같은 아이폰에서 X 로그아웃 → Y 로그인"(1·5번) 한 길만 썼고, 캡처는 밝은 화면 하나만 찍었다.
- 코드는 고치지 않았다.

### 0. 요약

| 구분 | 수 |
|---|---|
| 인수 조건 10개 중 통과 | 8 (1, 2, 4, 6, 7, 8, 9, 10번) |
| 통과, 일부 확인 불가 | 2 (3번 사용량 줄, 5번 알림. 아래 "확인 불가" 참고) |
| 실패 | 0 |
| **섞임 버그 (= 막는 버그)** | **0** |
| d86e6e1 (새 사용자 싫어하는 재료 빈 칸) | 고쳐짐 확인 |

판단: **두 계정 사이에 데이터가 섞이는 경로를 찾지 못했다.** 앱이 읽는 모든 주소를 양쪽 방향으로 훑었고, Y의 세션·확장 토큰·대화 입력으로 X의 칸·레시피·재료 번호를 넣어 모든 사용자 데이터 주소를 불렀으며(44개 확인), 매번 X의 데이터가 그대로인지 앱이 읽는 값 전체와 표별 줄 수로 비교했다. 같은 아이폰에서 X 로그아웃 → Y 로그인 뒤 화면·위젯 저장소에도 X의 값이 남지 않았다.

### 1. 이미 있는 테스트 (먼저 돌림)

| 명령 | 결과 |
|---|---|
| 표준 검사 `node scripts/clean-check/check.ts --keep` (HEAD `7db2eb2`) | 11단계 모두 통과. 루트 vitest 165파일 / 2,151개, mobile jest 614개, extension vitest 262개, 로그인 스모크(빌드한 서버) 통과 |
| 섞임 관련 테스트만 다시 (같은 worktree, `./node_modules/.bin/vitest run …`) | 11파일 / 144개 통과. `app/api/mixing-plan.b3-09`(14), `mixing-recipes.b3-10`(15), `mixing-settings.b3-11`(3), `data/assistant/mixing-context.b3-11`(2), `admin.b3-12`(20), `extension.b3-18`(19), `account-deletion.b3-15`(11), `ai-access.b3-13`(11), `ai-usage.b3-14`(4), `session-required.b3-02`(18), `db/seed/seed-database`(27) |
| 확장 Playwright `e2e/f3-10.e2e.ts`, `e2e/f2-41.e2e.ts` (같은 worktree, 테스트 잠금 안) | 36개 통과 (5.1분). 연결 안 됨·연결 끝남(401이면 토큰과 기억한 목록을 지움)·연결 끊기, 모두 담기 |

**테스트가 덮지 않던 것** (그래서 아래 E2E로 따로 확인함)

- 단위 테스트는 data 함수·Route Handler를 직접 부른다. 빌드한 Next 서버에 실제 세션 쿠키·확장 토큰으로 부르는 길은 없었다.
- `POST /api/assistant/proposals/apply`에 X의 번호를 넣은 **꾸민 적용 줄**, 대화 입력 미리 보기에서 **X의 레시피·재료 이름**을 부르는 설정 줄(비활성화·상시 재고·검색어·수정)은 섞임 테스트에 없었다 (`mixing-context`는 읽기 도구 7개와 `save_settings`만).
- 신청자 Z가 모든 사용자 데이터 주소를 부르는 검사는 주소 일부만 있었다(`session-required.b3-02`).
- 계정 삭제 뒤 **다른 사람의 줄 수**를 표마다 세는 검사, 같은 아이폰에서 계정을 바꾼 뒤의 **실제 앱 화면·위젯 저장소**.

### 2. 인수 조건별 결과

E2E는 qa가 만든 스크립트(아래 6절)로 돌렸다. 확인 131개, 실패 0개(마지막 실행). 숫자는 그 실행의 값이다.

| # | 결과 | 확인한 것 |
|---|---|---|
| 1 | 통과 | **X의 행동**: 일요일 초안 → 새로 짜기 → 대화 입력으로 수요일 저녁 외식 → 교체 → 금요일 저녁 외식 → 화요일 점심 평가 → 확정 → 장보기 "등심" 집에 있음 → 레시피 손으로 추가(새 재료 2개, 중복 방지 키) → 연어 구이 비활성화 → 양파 상시 재고 → 확장 연결 후 닭가슴살 쿠팡 상품 저장 → 설정 네 가지(2100/170/토 저녁, 싫어하는 재료, 155/52, 평가 시각 13:30) → 다음 주 수요일 저녁 기억해 둔 일정 → 12-21 주 식단·확정. 그 뒤 **Y로 앱이 읽는 주소 37개**(내 상태, 네 주의 식단·장보기·기억, 다가오는 기억, 레시피 목록, 재료, 상시 재고, 설정, Y의 레시피 19개 수정 보기)를 모두 불러 응답에 X의 레시피·재료 번호와 X가 넣은 글자(레시피 이름, 재료 이름, 싫어하는 재료, 쿠팡 상품 번호)가 하나도 없음. Y의 주는 초안 그대로, 외식·평가 없음, 설정 기본값, 양파 상시 재고 없음, 같은 이름 레시피(연어 구이)는 활성. **반대로** Y가 같은 일(교체·스킵·평가·확정·체크·레시피 추가·비활성화·숙주 상시 재고·확장 토큰으로 쿠팡 상품·설정 네 가지·기억해 둔 일정)을 한 뒤 X로 38개 주소를 훑어 Y의 것이 없음. **화면**: 같은 아이폰에서 X로 네 탭을 본 뒤 로그아웃하고 Y로 로그인해 네 탭을 봄. Y의 식단(12.8 1,655 kcal, 기준 1,900·150, 수요일 ✓), 장보기("등심" 체크 안 됨, 집에 있음 1), 레시피(목록 다섯 화면 모두 "QA엑스…" 없음, QA와이레시피 있음), 설정(140/45, 금요일 점심, "QA와이싫어함 가지"). X의 화면은 1,665 kcal, 기준 2,100·170, 목살 "또 먹을래". 대화 막대는 Y에서 "말로 시키기 · 꺼짐" |
| 2 | 통과 | 12-07 주에 X·Y 모두 식단이 있고 각자 확정했다. 체크: X "등심" 참 / Y "등심" 거짓, Y "안심" 참 / X "안심" 거짓. 상시 재고: X 양파만, Y 숙주만. 같은 이름 닭가슴살의 쿠팡 상품: X 9100001, Y 9200002. 같은 새 재료 이름("QA엑스재료")을 X·Y가 따로 한 줄씩 가진다. 같은 `Idempotency-Key`로 각자 레시피가 생겼다(39·40) |
| 3 | 통과, 사용량 줄은 일부 확인 불가 | X(AI 켜짐·동의)가 "수요일 저녁 외식" 대화 입력 → 적용 200 ok, X의 12-09 저녁 외식. **Y의 식단 21칸은 앞뒤가 글자 그대로 같다.** Y의 대화 입력·적용은 403 `ai_disabled`, 앱 대화 막대는 "말로 시키기 · 꺼짐". 승인 화면 사용자 목록의 Y 이번 달 호출 0. **X의 사용량이 늘었는지는 E2E로 볼 수 없었다**: 가짜 AI(`data/ai/e2e-ai-script.ts`)는 `ai_usage`를 남기지 않고, 실제 Claude 호출은 하지 않았다. 대신 코드(`data/ai/assistant-model.ts`가 `deps.userId`로 `recordAiUsage`, 라우트가 세션의 `userId`를 넘김)와 단위 테스트(`ai-usage.b3-14` "사람마다 이번 달 호출 수")로 확인 |
| 4 | 통과 | 서버 오늘 2026-12-06(일)로 `GET /api/cron/sunday-draft`(Bearer CRON_SECRET) 한 번 → 200, 결과 2명분. 12-07 주 식단: X 1, Y 1, Z 0. DB에서 두 초안의 레시피 칸 마다 식단 주인과 레시피 주인을 비교해 어긋난 칸 0. `ai_usage`에 Y 줄 없음. 이 서버에는 AI 키가 없어 판정기가 아무에게도 넘어가지 않으므로, "X에게만 판정기"는 단위 테스트 `mixing-plan.b3-09` B3-17 1~3번(AI 켜짐·동의일 때만)으로 확인 |
| 5 | 통과, 알림은 일부 확인 불가 | **위젯**: 시뮬레이터 앱 그룹 저장소(`group.com.jhs851.jipbap` plist의 `__expo_widgets_TodayMeals_timeline`)를 직접 읽음. X 로그아웃 직후 "오늘 식단을 아직 받지 못했습니다"(kind `unknown`) 한 칸뿐이고, Y 로그인 뒤에는 Y의 12-08(1,655 kcal, 점심 소고기 안심, 간식 셰이크 2스쿱 + 사과, 저녁 연어 구이)로 바뀜. X의 메뉴(목살, 1,665 kcal)는 어느 때에도 없음. 보던 주·내 상태 파일은 로그아웃 뒤 `null`. **예약 알림**: jest `auth-entry.test.tsx` "F3-01 5·6번"이 로그아웃 때 `cancelAllScheduledNotificationsAsync`와 예약 목록 비움을 확인한다. 시뮬레이터에서는 알림 권한을 주지 않아 예약 자체가 없었고, iOS의 실제 예약 목록은 보지 못했다 |
| 6 | 통과 | Z의 세션으로 사용자 데이터·AI·동의·확장 연결 코드·관리자 주소 38개를 모두 부름 → 모두 403 `pending_approval`. `/api/me`는 Z 자신의 pending 상태뿐(다른 이메일 없음). 가짜 확장 토큰 401. Z의 시도 앞뒤로 X의 데이터 같음. Z에게 식단·레시피·재료·설정·동의·확장 토큰 0줄. 확장은 연결 코드를 앱(승인됨 + 자동 담기)에서만 받으므로 Z는 연결할 수 없다(아래 9번과 같은 길) |
| 7 | 통과 | 아래 3절의 주소 목록을 API 문서와 대조했고, Y의 세션·확장 토큰·대화 입력으로 X의 번호를 넣어 모두 불렀다. 모두 문서의 "없음과 같은 응답"이거나 403/401이고, 앞뒤로 X의 앱 값 전체와 표 17개의 X 줄 수가 같다. X 닭가슴살의 쿠팡 상품(9100001)·검색어도 그대로 |
| 8 | 통과 | Y가 `POST /api/auth/delete-user`(비밀번호)로 삭제 → 200. X의 표별 줄 수 17개 항목이 삭제 전과 같음(식단 2, 칸 42, 체크 1, 평가 1, 레시피 20, 재료 줄 90, 재료 25, 쿠팡 상품 1, 기억 1, 중복 방지 키 1, 설정 1, 동의 1, 확장 토큰 1 등). Y의 줄은 모두 0. 삭제 뒤 Y의 확장 토큰 401 |
| 9 | 통과 | Y(자동 담기 꺼짐)는 연결 코드가 403 `auto_cart_disabled` → 확장에 로그인할 수 없어 X의 목록·상품이 보일 길도, "모두 담기"를 쓸 길도 없다. 심바가 Y의 자동 담기를 켜고 Y가 연결한 경우에도: Y 토큰으로 X만 확정한 주의 장보기 `list: null`, 12-07 장보기는 Y의 앱 목록과 글자 그대로 같고 X의 번호·상품 없음, X 재료 쿠팡 상품 저장·지우기 `unknown_ingredient`, 확장 주소 밖(설정) 401. X가 이미 쓴 연결 코드 재사용 400 `pairing_code_invalid`. 확장 쪽은 연결 끝남·끊기 때 계정 데이터 기억을 지운다(`extension/src/background/connection.ts`의 `forgetAccountData`, Playwright f3-10 통과) |
| 10 | 통과 | 이 절 |

**d86e6e1 다시 확인 (통과)**: 승인 직후 Y의 `GET /api/settings`는 싫어하는 재료 `""`, 나머지는 코드 기본값(1800/165/일 점심, 150/50, 알림 14:00·21:00 켜짐). 같은 시점 X(심바 흉내 계정)의 문장은 그대로 있고 Y에게 들어가지 않았다. Y는 레시피 19·재료 23을 받았다.

### 3. 7번 주소 목록과 API 문서 대조

대조한 곳: `docs/api-v2.md`의 주소 전부(본문의 예 포함), `docs/api-v3.md` 1·3·4장, 실제 `app/api/**/route.ts` 43개와 각 파일의 입구 함수(`runApi`·`runExtensionApi`·`runAiApi`·`runAdminApi`·`runSessionApi`·`runPublicApi`).

| 주소 | 입구 | Y가 X의 값으로 부름 (E2E) | 결과 |
|---|---|---|---|
| `GET /api/weeks/{w}/plan` | runApi | X만 있는 주 | `plan: null` |
| `POST …/plan/confirm` | runApi | X만 있는 주 | `no_plan` |
| `POST …/plan/regenerate` | runApi | Y의 주 | 자기 식단만, X 그대로 |
| `PUT /api/meals/{d}/{s}/recipe` | runApi | X만 있는 주 칸 / Y 칸에 X 레시피 2개 | `no_plan` / `not_a_candidate` |
| `PUT·DELETE …/out` | runApi | X만 있는 주 칸 | `no_plan` |
| `PUT·DELETE …/rating` | runApi | X가 평가한 날짜·끼니 | Y 자기 칸에만, X 평가 그대로 |
| `GET /api/weeks/{w}/shopping-list` | runExtensionApi | 세션·확장 토큰, X만 확정한 주 | `list: null` |
| `PUT …/shopping-checks/{id}` | runApi | X 재료 번호 | `no_confirmed_plan` (Y 확정 주에서는 단위 테스트의 `unknown_ingredient`) |
| `GET /api/weeks/{w}/remembered-meals`, `GET /api/remembered-meals` | runApi | — | Y 것만 (훑기) |
| `DELETE /api/remembered-meals/{d}/{s}` | runApi | X의 12-16 저녁 | ok, X 기억 남음 |
| `GET /api/recipes`, `GET /api/ingredients`, `GET /api/staples` | runApi | — | Y 것만 (훑기) |
| `GET·PUT /api/recipes/{id}`, `PUT …/active` | runApi | X 레시피 2개 | `not_found` |
| `POST /api/recipes`, `PUT /api/recipes/{Y id}`, `POST …/nutrition-estimate` | runApi | X 재료 줄 | `invalid_input` + `unknown_ingredient` |
| `PUT /api/staples/{id}` | runApi | X 재료 2개 | `unknown_ingredient` |
| `PUT·DELETE /api/ingredients/{id}/coupang-product` | runExtensionApi | 세션·확장 토큰 각각 | `unknown_ingredient` |
| `GET·PUT /api/settings`, `PUT …/disliked-ingredients·nutrition-extra·rating-reminders` | runApi | 번호 없음 | Y 한 줄만 (양쪽 설정 비교) |
| `POST /api/assistant/proposals` | runAiApi | X 레시피·재료 이름 4줄, X 번호·X만 있는 주 5줄 | 적용할 줄 0, 사유만 (`recipe_not_found` 등), X 번호 없음 |
| `POST /api/assistant/proposals/apply` | runAiApi | 꾸민 줄 6종 (교체, 체크, 비활성화, 상시 재고, 검색어, X만 있는 주 확정) | 모두 저장 안 됨, X 그대로 |
| `POST /api/extension/pairing-code` | runApi | 자동 담기 꺼짐 | 403 `auto_cart_disabled` |
| `POST·DELETE /api/extension/token` | runPublicApi(코드·토큰이 증명) | 쓴 코드 재사용 / 세션으로 DELETE | 400 / 401 |
| `/api/admin/*` 6개 | runAdminApi | 일반 사용자 Y | 403 `not_admin` |
| `/api/me`, `/api/me/application`, `/api/me/apple-authorization`, `/api/me/ai-consent` | runSessionApi·runApi | 번호를 받지 않음 (자기 것만) | — |
| `GET /api/today`, `GET /api/week-to-show` | runPublicApi | 사용자 데이터를 읽지 않음 (코드 확인) | — |
| `/api/cron/*` | CRON_SECRET | 4번 | — |
| `/api/auth/*` | 로그인 라이브러리 | 계정 삭제(8번) | — |

**목록에서 빠진 주소 없음.** 문서에만 있고 코드에 없는 주소는 다음뿐이고 모두 "만들지 않음"으로 적혀 있다: `GET /api/ratings/menus`(api-v2 4.7 "앱용 API는 없다"), `GET /api/today/summary`(10.2 "만들지 않는다"), `PUT /api/devices/…`(10.3 초안), `/api/ai-lock/*`(api-v3 B3-13에서 지움, 404 `unknown_endpoint`).

### 4. 발견한 버그

**섞임 버그 0건, 그 밖의 버그 0건.**

관찰 (버그로 올리지 않음, 판단은 리더십):

- **OBS-1 알림 권한 "나중에" 기억이 로그아웃 뒤에도 남는다 (사소, fe)**: `mobile/src/notifications/permission-prompt-storage.ts`의 `notification-prompt-declined.json`은 `clearLocalAccountData`가 지우는 목록에 없다. X가 확정 뒤 앞 경고에서 "나중에"를 고르면, 같은 아이폰의 Y는 확정해도 앞 경고가 저절로 나오지 않는다(설정에서 켤 수는 있다). 계정 데이터가 아니라 기기 선택이고 iOS 권한도 기기 단위라 섞임은 아니다. 지울지 둘지는 designer·fe 판단. (코드로 확인, 화면 재현은 하지 않음)
- **OBS-2 E2E 가짜 AI는 AI 사용량을 남기지 않는다 (테스트 도구, be)**: 그래서 3번의 "승인 화면 사용량이 X에만 늘었다"를 E2E로 볼 수 없었다. 가짜 AI가 토큰 0으로라도 `recordAiUsage`를 부르면 다음 묶음부터 E2E로 볼 수 있다. backlog 후보.
- **OBS-3 Maestro `scrollUntilVisible`이 SE의 레시피 목록 끝 줄에서 들쭉날쭉하다 (테스트 도구, fe)**: 줄이 화면에 다 보이는데도 "No visible element"로 끝난 실행이 3번 있었다(글자·id 둘 다). qa 흐름은 한 화면씩 밀며 찍는 방식으로 바꿨다. 앱 흐름에 같은 단계를 쓸 때 참고.

### 5. 확인 불가 (미확인)

- 3번의 "승인 화면 이번 달 AI 사용량이 X에만 늘었다"를 돌아가는 서버로 보지 못했다. 실제 Claude를 부르지 않는 규칙이고 가짜 AI는 기록하지 않는다(OBS-2). 코드 경로와 단위 테스트로만 확인했다.
- 5번의 "예약된 로컬 알림"을 iOS의 실제 예약 목록으로 보지 못했다. 시뮬레이터에 알림 권한을 주지 않았고, jest(대역)로만 확인했다. 실기기 확인은 심바 몫으로 남긴다.
- 위젯은 홈 화면에 올린 모습이 아니라 위젯이 그리는 저장소(타임라인 값)를 읽었다.
- 1번 화면 확인은 X → Y 한 방향만 시뮬레이터로 했다. Y → X 방향은 API(38개 주소)로만 확인했다. 같은 코드(`clearLocalAccountData`)를 지나므로 결과가 다를 이유는 찾지 못했다.
- Apple·Google로 가입한 계정은 쓰지 않았다(이메일 계정만). 섞임은 사용자 id로 갈리므로 로그인 수단과 상관없다고 보지만 직접 보지는 않았다.

### 6. 다시 돌리는 법

qa 스크립트는 저장소 밖 임시 폴더에 있다(세션이 끝나면 지워질 수 있다). 다음 묶음에서 다시 쓰려면 be가 표준 스크립트로 옮기는 것을 권한다.

- `run-api.ts setup|delete`: E2E 서버(3100)·로컬 DB(54329)에 X·Y·Z를 만들고 위 확인을 한다. 계정·순서·확인 목록은 파일 머리말과 `check(…)` 줄.
- `drive.zsh`: 테스트 잠금 안에서(`node scripts/test-lock.ts zsh drive.zsh`) 앱 번들 → DB → 서버(오늘 12-06) → `setup` → 서버(오늘 12-08) → 시뮬레이터 X 흐름(`x-then-out.yaml`) → 위젯 저장소 복사 → Y 흐름(`y-in.yaml`) → `delete` 순서.
- 캡처: Y 식단·장보기·레시피 5장·설정, X 식단·장보기·레시피·설정·로그아웃 (같은 폴더 `out/maestro-x`, `out/maestro-y`).
