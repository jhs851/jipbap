# 집밥 플래너

일주일 식단을 한 번에 정하고 장보기 목록을 만드는 1인용 웹 앱이다.

- 무엇을 만드는지: [`SPEC.md`](SPEC.md)
- 어떻게 일하는지: [`TEAM.md`](TEAM.md)
- 기술 스택과 그 이유: [`docs/stack.md`](docs/stack.md) (컨펌 기록은 11장)
- 티켓과 인수 조건: [`docs/tickets.md`](docs/tickets.md)
- be가 fe에게 주는 앱용 API: [`docs/api-v2.md`](docs/api-v2.md) (v1의 순수 함수·서버 함수 문서는 이력으로 [`docs/archive/api.md`](docs/archive/api.md))
- DB 구조, 마이그레이션, 시드: [`db/README.md`](db/README.md)

## 이 저장소는 공개다

누구나 이 저장소와 커밋 이력을 볼 수 있다. 아래 값은 코드, 문서, 커밋 메시지 어디에도 넣지 않는다.

- DB 연결 주소와 DB 비밀번호
- `CRON_SECRET` 값
- 그 밖의 비밀 값 (API 키, 토큰 등)

값은 PC의 `.env.local`과 배포처(Vercel)의 환경 변수에만 둔다. `.env.local`은 `.gitignore`에 들어 있어 커밋되지 않는다. 저장소에는 변수 이름만 적은 [`.env.example`](.env.example)만 있다.

## 필요한 것

| 무엇 | 버전 | 고정한 곳 |
|---|---|---|
| Node.js | 26 (지금 26.13.1) | `.nvmrc`, `package.json`의 `engines` |
| pnpm | 12.23.0 | `package.json`의 `packageManager` |

심바의 PC에는 be가 B-01에서 둘 다 설치했다. 다른 PC에서 처음 받을 때만 아래를 한다.

```bash
# 1. Node.js 26 (nvm)
nvm install 26

# 2. pnpm. Node 26을 쓰는 상태에서 설치한다. nvm의 Node 26 폴더 안에만 들어간다.
nvm use
npm install -g pnpm@12.23.0
```

- Node.js 25부터 Corepack이 Node.js에 들어 있지 않아서 pnpm을 npm으로 설치한다.
- `nvm install`은 nvm의 LTS 목록을 새로 받아 온다. nvm 기본값이 `lts/*`인 PC에서는 이 명령 뒤에 새 터미널의 기본 Node.js가 26으로 바뀔 수 있다.
- Node 26이 아닌 버전으로 `pnpm install`을 돌리면 설치가 거절된다 (`pnpm-workspace.yaml`의 `engineStrict`).

## 설치와 실행

```bash
# 1. 이 저장소의 Node.js 버전(26)으로 바꾼다. 터미널을 새로 열 때마다 한다.
nvm use

# 2. 의존성 설치
pnpm install

# 3. 환경 변수 파일을 만든다. 값은 아래 "심바가 할 일"을 따라 넣는다.
cp .env.example .env.local

# 4. 개발 서버
pnpm dev
```

브라우저에서 <http://localhost:3000>을 열면 식단 화면이 보인다 (F-01까지는 화면 4개가 빈 틀이고 아래에 하단 탭이 있다). 지금의 앱은 DB를 읽지 않아서 `.env.local`에 값이 없어도 뜬다. DB를 쓰는 기능(B-02부터)에는 값이 필요하다.

```bash
# 5. DB 연결 확인
pnpm db:check
```

연결 주소 두 개로 각각 접속해 보고 한 줄씩 `[성공]` 또는 `[실패]`를 출력한다. 주소와 비밀번호는 출력하지 않는다. 주소를 아직 넣지 않았으면 "주소가 없습니다"가 나온다. 접속할 때 서버 인증서를 검증한다. 인증서 파일(`db/certs/supabase-ca.crt`)이 없으면 접속하지 않고 무엇을 해야 하는지 알려 준다.

```bash
# 6. 테이블을 만들고 시드(재료 23개, 레시피 19개, 설정 기본값)를 넣는다. 새 DB에 한 번 한다. 여러 번 해도 된다.
pnpm db:migrate
pnpm db:seed
```

개발용 Supabase 프로젝트에는 be가 2026-11-28에 이미 적용했다. DB 쪽 설명은 [`db/README.md`](db/README.md)에 있다.

## 명령

| 명령 | 하는 일 |
|---|---|
| `pnpm dev` | 개발 서버 (<http://localhost:3000>) |
| `pnpm build` | 운영용 빌드. 타입 검사도 함께 돈다 |
| `pnpm start` | 빌드한 것을 실행 |
| `pnpm check` | 타입 검사 + 린트 + 테스트. **작업을 마칠 때 돌린다** |
| `pnpm typecheck` | 타입 검사만 (TypeScript 7) |
| `pnpm lint` | 린트와 포맷 검사만 (Biome) |
| `pnpm format` | Biome이 고칠 수 있는 것을 고친다 |
| `pnpm test` | 테스트만 (Vitest) |
| `pnpm db:check` | DB 연결 확인 (서버 인증서 검증 포함) |
| `pnpm db:migrate` | 아직 적용하지 않은 DB 구조 변경(`db/migrations/`)을 적용한다 |
| `pnpm db:seed` | 재료와 레시피 시드를 넣는다. 이미 있는 것은 건드리지 않는다 |
| `pnpm db:verify` | 실제 DB에서 RLS, 읽기·쓰기, 묶음 트랜잭션을 확인한다. 데이터를 바꾸지 않는다 |
| `pnpm db:prod:setup` | **운영용** DB에 마이그레이션과 시드를 넣는다. 주소는 실행할 때 화면에 보이지 않게 붙여 넣는다. `.env.local`을 쓰지 않는다. 아래 "5. 배포 (B-19)" |
| `pnpm ai-logs:setup` · `pnpm ai-logs:download --from … --to …` | 심바 계정의 말로 시키기 기록을 저장소 밖 폴더에 내려받는다 (처음 한 번 setup, 그 뒤 기간만). `scripts/assistant-log/README.md` |
| `pnpm dev-admin setup` · `check` · `copy` | 개발 DB의 개발용 관리자 계정(`dev-admin@example.com`, 승인 화면용)을 만들고 확인한다. 비밀번호는 저장소 밖 `~/jipbap-dev/dev-admin.json`에만, 심바는 `copy`로 암호 앱에 넣는다. 운영 프로젝트면 거절. `scripts/dev-admin/README.md` |
| `pnpm db:generate` | `db/schema.ts`를 고친 뒤, 달라진 만큼의 SQL 파일을 만든다 (be가 쓴다) |
| `pnpm test:lock <명령>` | 테스트 잠금을 잡고 명령을 돌린다 (아래 "E2E 테스트 서버와 잠금") |
| `node scripts/clean-check/check.ts` | 표준 검사: 커밋 하나를 깨끗한 worktree에서 설치부터 전부 검사한다 (아래 "표준 검사와 커밋 전 검사") |
| `node scripts/auth-smoke/run.ts` | 로그인 스모크: 빌드한 Next 서버 + E2E용 로컬 DB에 앱(Expo) 모양의 요청(가입·로그인·세션·로그아웃, `expo-origin`)을 보내 500 없이 도는지 본다. 테스트 잠금을 잡는다. `--no-build`는 이미 빌드한 `.next`를 쓴다. vitest가 못 잡는 "진짜 Next 요청 객체" 문제를 잡는다 (2026-12-01 f7a6213 버그) |
| `node scripts/mixing-e2e/run.ts` | 두 계정 섞임 검사 (QA3-01을 옮긴 것). 아래 "두 계정 섞임 검사" |
| `pnpm e2e:db` | E2E 테스트용 로컬 DB를 띄운다 (이 PC 안에서만 도는 내장형 Postgres). 앱 Maestro는 손으로 띄운다 (PC 확장 E2E는 F3-45로 지웠다) |
| `pnpm e2e:db:reset` | 띄워 둔 E2E용 로컬 DB의 모든 테이블을 비우고 시드를 다시 넣는다. Supabase의 DB(개발용, 운영용)에는 접속하지 않는다 |

## 표준 검사와 커밋 전 검사

v2 회고(`docs/retro-v2.md` 4장)로 정한 검사 방법이다. 여러 역할이 같은 폴더에서 일하므로, 검사는 작업 트리가 아니라 **커밋을 깨끗한 곳에 꺼내** 한다.

```bash
nvm use 26
node scripts/clean-check/check.ts                 # HEAD를 검사
node scripts/clean-check/check.ts --ref fd1b4a3   # 커밋을 골라 검사
node scripts/clean-check/check.ts --keep          # 실패를 들여다보려고 worktree를 남긴다 (경로를 알려 준다)
```

- **하는 일**: 테스트 잠금을 잡고(이미 잠금 안이면 그대로) → 임시 폴더에 그 커밋의 git worktree를 만들고 → 그 안에서만 `pnpm install --frozen-lockfile` → `./node_modules/.bin/…`을 직접 불러 루트 next typegen·tsc·biome·next build·로그인 스모크(빌드한 서버 + E2E DB, `scripts/auth-smoke/run.ts --no-build`)·vitest, mobile tsc·jest, extension tsc·biome·vitest를 차례로 돌린다. 하나가 실패해도 끝까지 돌리고 마지막에 통과·실패 표를 보인다. 하나라도 실패하면 종료 코드 1이다. 끝나면(Ctrl+C 포함) worktree를 지운다.
- **작업 트리의 커밋 안 된 변경은 검사하지 않는다.** 검사할 것을 먼저 커밋한다.
- `--here [--only . | mobile | extension]`: GitHub Actions용이다 (아래 5-7). 잠금·worktree·설치 없이 저장소 폴더에서 검사만 돈다. 맥에서는 쓰지 않는다.
- **막는 것** (12/1 공용 링크 808개 사고): 설치 전에 worktree에 node_modules가 있으면(링크든 복사든) 멈춘다. 설치 뒤 worktree 밖을 가리키거나 끊어진 링크가 있으면 멈춘다. 검사 도중 메인 트리의 `node_modules/.modules.yaml`이 바뀌면 실패로 알린다(누가 메인 트리에 설치한 것이니 리더십에 보고).
- pnpm 스크립트(`pnpm check` 등)를 거치지 않는다. pnpm이 실행 전에 설치 단계를 저절로 돌린 일이 있어서다. 설치는 위 한 번뿐이다. pnpm은 `package.json`의 `packageManager`와 같은 버전(PATH의 pnpm 또는 corepack)을 찾아 쓴다.
- 시간: 설치 몇 초 + build 약 1분 + 루트 vitest 약 2~3분 + mobile jest 약 1분. 잠금을 잡고 있는 동안 다른 역할의 E2E는 기다린다.

**커밋 전 검사 (pre-commit 훅)**: `domain/api-responses.ts`(앱용 API 응답 타입)를 바꾸는 커밋은 앱 타입 검사(`mobile` tsc)를 통과해야 커밋된다. 그 밖의 커밋에는 아무것도 하지 않는다. 훅은 `.githooks/pre-commit`에 있고, 저장소를 새로 받았으면 한 번 켠다:

```bash
git config core.hooksPath .githooks
```

- `git commit --only -- <경로>`로 커밋해도 그 커밋에 든 파일을 보고 판단한다. 검사는 작업 트리의 mobile 코드로 한다.
- `--no-verify`로 건너뛰지 않는다. 실패하면 mobile의 타입 오류를 고치거나 fe에게 알린다.

## E2E 테스트 서버와 잠금

**v1 웹 화면의 Playwright E2E(`pnpm e2e`, `e2e/*.e2e.ts`, 루트 `playwright.config.ts`)는 v2에서 웹 화면과 함께 걷어냈다** (F2-30, decisions.md 2026-12-01 Q49). 걷어내기 직전 커밋은 `docs/tickets-v2.md` F2-30 상태 줄에 있다.
남은 것은 앱과 확장의 E2E가 함께 쓰는 E2E 서버(운영 빌드를 3100번 포트에, 로컬 DB 54329)와 테스트 잠금이다.

- 앱 Maestro: `JIPBAP_SIM_APP=<EAS 시뮬레이터 빌드 app> mobile/scripts/maestro.sh all`(`pnpm --filter mobile e2e`)이 서버와 DB까지 띄운다. 기기는 iOS 26 런타임 (`mobile/README.md` "Maestro").
- 웹뷰 주입 가짜 페이지 Playwright: `pnpm --filter extension e2e:mobile` (`extension/README.md`). 서버·DB가 필요 없고 잠금도 잡지 않는다.
- 3100·54329번 포트를 쓴다. 그 포트에 다른 서버가 떠 있으면 시작하지 않는다. 개발 서버(3000)는 켜 둔 채로 돌려도 된다.
- **테스트 잠금**: `pnpm --filter mobile e2e`(Maestro)는 시작할 때 이 맥에 하나뿐인 잠금(`scripts/test-lock.ts`, 파일은 임시 폴더의 `jipbap-test.lock`)을 잡는다. 누가 돌리고 있으면 `[테스트 잠금] … 기다립니다: <명령> (pid, 시작 시각, 폴더)`를 한 줄 출력하고 끝날 때까지 기다렸다가 돈다. **기다리는 실행은 온 순서대로 돈다** (대기열 `jipbap-test.lock.queue/`의 번호표. 앞에 기다리는 실행이 있으면 `먼저 온 n개가 끝날 때까지 차례를 기다립니다`). 끝나면(성공·실패·Ctrl+C) 풀리고, 죽은 프로세스가 남긴 잠금과 번호표는 다음 사람이 자동으로 치운다.
- 손으로 여러 단계를 돌릴 때(`pnpm e2e:db` + 3100 서버 + `maestro test …`)는 `pnpm test:lock zsh`로 잠금을 잡은 셸을 열고 그 안에서 돌린 뒤 `exit`한다. 그 셸 안의 `pnpm --filter mobile e2e`는 기다리지 않는다.
- **실제 AI 키는 E2E 서버에 들어가지 않는다**: E2E 서버를 띄우는 곳(maestro.sh, 두 계정 섞임 검사, 로그인 스모크)은 모두 `db/e2e/server-env.ts`의 `readE2eServerEnv`를 넘기고, 이 값은 `ANTHROPIC_API_KEY`를 빈 값으로 넣는다. `next start`가 `.env.local`을 읽어도 넘긴 값이 이긴다. 서버도 E2E 서버(`E2E_TODAY` 또는 E2E용 로컬 DB)에서는 키를 없는 것으로 다룬다(`data/ai/claude.ts`). 새 E2E 실행기를 만들 때도 `readE2eServerEnv`를 넘긴다.
- **가짜 AI (앱 Maestro의 대화 흐름용)**: E2E 서버를 `E2E_AI_SCRIPT=<대본 JSON 경로>`로 띄우면 대화 입력(`POST /api/assistant/proposals`)이 실제 Claude 대신 대본으로 답한다 (`data/ai/e2e-ai-script.ts`). 할 일 목록·미리 보기·답 검사·레시피 초안 만들기는 실제 코드 그대로 돈다.
  - **E2E 서버에서만 켜진다**: Vercel이 아니고, `E2E_TODAY`가 있고, `DATABASE_URL`이 `127.0.0.1:54329`일 때만. 하나라도 어긋나면 켜지 않고 500으로 멈춘다(조용히 실제 AI로 가지 않는다). 대본은 요청마다 다시 읽는다.
  - 대본 모양 (예: `e2e/ai-scripts/sample.json`):
    - `proposals`: `{ "text": 사용자 문장(앞뒤 공백을 뗀 글자 그대로), "turns": [[도구 호출…], …] }`. `turns[n]`은 n번째 AI 호출이 부르는 도구들 `{ "name", "input" }`(도구 이름·입력은 `docs/api-v2.md` 10.6·10.7·10.11·10.13). 빈 배열이거나 모자라면 도구 없이 끝낸다. `"fail": true`면 AI 실패(`ai_failed`).
    - `recipeDrafts`: `{ "match": 프롬프트에 들어 있을 글자(메뉴 이름 등), "output": 초안 모델의 답(`domain/recipe-draft.ts`의 `RecipeDraftModelOutput`) }`. `"fail": true`면 AI 실패, `"output": null`이면 형식이 틀린 답.
    - 세 목록(`proposals`·`recipeDrafts`·`photoReads`)의 항목마다 `"delayMs": 3000`처럼 기다릴 시간(0~30000 ms)을 줄 수 있다. 그만큼 기다린 뒤 답한다(대화는 AI 호출마다). 앱의 "읽는 중" 같은 기다림 화면을 Maestro로 찍을 때 쓴다.
    - 대본에 없는 문장은 `ai_failed`이고 서버 로그에 `[E2E 가짜 AI] 대본에 없는 문장`이 남는다. 날짜는 서버의 오늘(`E2E_TODAY`)과 보는 주에 맞춰 적는다.
    - 되묻기 대화(B3-38): 이어 말하기(`POST /api/conversations/{id}/messages`)도 같은 대본을 쓴다. `text`는 그 턴에 사용자가 보낸 말 하나다(앞 턴들은 보지 않는다). 되물으려면 도구 `ask_clarification` `{ "question": … }`을 부르게 적고, 요청에 `features: ["conversation"]`이 있어야 그 도구가 AI에게 간다. 예: `e2e/ai-scripts/b3-38.json`("다음 주에 외식 하나 넣어 줘" → 되묻기, "목요일 저녁" → 12-10 저녁 외식). 몸 정보 도구(B3-44)는 `features`에 `"body_info"`도 있어야 AI에게 간다. 예: `e2e/ai-scripts/b3-44.json`(오늘 2026-12-07, docs/api-v3.md 8.14).

### 두 계정 섞임 검사 (QA3-01 회귀)

qa가 **묶음이 끝날 때마다** 돌린다. 두 계정 사이에 데이터가 섞이지 않는지 빌드한 서버로 본다. 결과 기록은 그 묶음의 qa 보고서에 붙인다.

```bash
nvm use 26
node scripts/mixing-e2e/run.ts                  # next build → E2E DB → 서버 → 검사 (약 2분, 검사만 약 15초)
node scripts/mixing-e2e/run.ts --no-build       # 이미 빌드한 .next를 쓴다 (표준 검사 --keep worktree 안에서 돌릴 때)
mobile/scripts/maestro.sh qa3-01-1-5            # 같은 아이폰에서 X 로그아웃 → Y 로그인 (all에도 든다)
```

- **서버 검사** (`scripts/mixing-e2e/`): 테스트 잠금을 잡고, E2E DB와 서버(3100, 오늘 2026-12-06, 가짜 AI 대본 `e2e/ai-scripts/qa3-01.json`)를 띄워 X(E2E 계정)·Y(승인)·Z(신청자)를 만든다. 앱 주소를 서로의 세션·확장 토큰·대화 입력으로 부르고, 앞뒤로 X의 데이터와 표별 줄 수가 같은지 본다 (확인 190개, B3-37 대화 기록·B3-38 되묻기 대화·B3-40~41 몸 정보·B3-43 공식 추천·B3-44 대화로 몸 정보 포함 — 대화는 가짜 AI 대본으로 만든다). 실패가 하나라도 있으면 종료 코드 1. 운영·개발 DB와 실제 Claude에는 닿지 않는다.
- **새 주소를 빠뜨리지 않는 장치**: `scripts/mixing-e2e/endpoints.ts`가 주소 표다. `app/api`에 route를 더하거나 빼면 표준 검사의 vitest(`endpoints.test.ts`)가 실패하고, 표의 경로가 `docs/api-v2.md`·`api-v3.md`에 없어도 실패한다. 표에 `"call"`로 넣은 주소를 검사가 부르지 않으면 위 명령이 실패한다. 새 주소는 표에 한 줄을 더하고 `check.ts`의 Y 공격·Z 거절·훑기 중 맞는 곳에서 부른다.
- **앱 흐름** (`mobile/.maestro/qa3-01-1-5.yaml`, 시작 상태 `e2e/app-prepare/qa3-01.ts`): X로 네 탭을 본 뒤 로그아웃하고 Y로 로그인해 네 탭에 "QA엑스…"가 없는지 본다. 위젯 저장소와 예약 알림은 보지 않는다(QA3-01 때는 시뮬레이터 앱 그룹 저장소를 손으로 읽었다, `docs/qa-report-v3.md` 5번).

### E2E가 쓰는 DB (B-21)

E2E 테스트는 **이 PC 안에서 도는 내장형 Postgres**(PGlite)를 쓴다 (`docs/stack.md` T10, 심바 결정 2026-11-29). 운영용 DB가 아니고, `pnpm dev`가 쓰는 개발용 DB(Supabase)도 아니다. Supabase에 접속하지 않는다.

- **필요한 환경 변수가 없다.** 주소는 `127.0.0.1:54329`로 코드에 고정돼 있다 (`db/e2e/local-target.ts`). `.env.local`에 넣을 값도, 만들 계정도 없다. 테스트 때 서버에 주는 `DATABASE_URL`은 `db/e2e/server-env.ts`의 값이다(앱 Maestro는 손으로 넣는다. `docs/api-v2.md` 7.2).
- **띄울 때마다 새 DB다.** 빈 DB에 테이블을 만들고 시드(재료 23, 레시피 19, 설정 기본값)를 넣은 뒤 접속을 받는다. 끄면 데이터가 사라지고 파일을 남기지 않는다.
- **초기화는 개발용 데이터를 지우지 않는다.** `pnpm e2e:db:reset`과 테스트의 초기화는 이 로컬 DB의 모든 테이블을 비우고 시드를 다시 넣는다. 접속 대상이 이 PC의 로컬 DB 하나로 고정이라, `pnpm dev`로 앱을 써 보며 넣은 식단과 레시피(개발용 Supabase 프로젝트)는 건드리지 않는다.
- **접속되는지 확인하는 법**: 한 터미널에서 `pnpm e2e:db`를 실행해 `[성공] … 듣는 중`이 나오는지 보고, 다른 터미널에서 `pnpm e2e:db:reset`이 `[성공]`으로 끝나는지 본다. Supabase 프로젝트의 일시 정지는 E2E와 상관없다 (개발용 DB를 쓰는 `pnpm dev`에는 상관있다. 그쪽은 `pnpm db:check`로 본다).
- **E2E는 한 번에 하나씩 돌린다.** 포트 하나를 쓰므로 앱 Maestro 실행 둘을 동시에 돌릴 수 없다(위 잠금이 막는다). DB를 스스로 띄우던 PC 쿠팡 확장 E2E는 F3-45로 지웠다.
- 운영 Postgres와 완전히 같은 프로그램은 아니다. DB 구조 변경을 운영에 적용하기 전에 진짜 Supabase에서 돌려 보는 일은 개발용 프로젝트에서 한다 (`db/README.md`).
- 테스트에서 "오늘"을 고정하는 법과 시작 상태(확정된 주, 외식이 있는 주)를 만드는 법은 [`docs/archive/api.md`](docs/archive/api.md) 15장에 있다.

초기화 명령이 엉뚱한 DB를 지우지 않게 막아 둔 것:

1. 접속 대상이 코드에 고정돼 있다. 초기화와 준비 함수는 `127.0.0.1:54329`에만 접속하고 환경 변수의 주소(`DATABASE_URL` 등)를 읽지 않는다. Supabase의 DB에 닿을 길이 없다.
2. 접속한 뒤 DB 안에 "E2E 테스트용" 표시가 없으면 아무것도 지우지 않는다. 표시는 로컬 DB 서버가 뜰 때 빈 DB에만 만든다. 같은 포트에 다른 Postgres가 떠 있어도 그 DB를 비우지 않는다.
3. Vercel에서는 실행되지 않는다.
4. 앱의 DB 연결은 서버 인증서를 항상 검증한다. TLS 없이 붙는 대상은 `127.0.0.1:54329` 하나뿐이고, 이 예외를 켜는 설정은 없다. Supabase 주소에는 걸리지 않고 Vercel에서도 걸리지 않는다 (`db/tls.ts`).

## 심바가 할 일

에이전트가 대신할 수 없는 계정 가입과 비밀 값 입력뿐이다.

### 1. Supabase 가입

- <https://supabase.com>에서 직접 가입한다. Vercel Marketplace를 거치지 않는다.
- **평소 읽는 메일 주소**로 만든다. 프로젝트가 일시 정지되기 전의 경고 메일이 이 주소로 온다.
- 2단계 인증을 켜 두기를 권한다.

### 2. 개발·E2E용 프로젝트 만들기

- 리전: Northeast Asia (Seoul)
- DB 비밀번호: 대시보드가 만들어 주는 값을 쓰고 비밀번호 관리자에 둔다.
- 만든 직후 대시보드의 Data API 설정에서 Data API를 끈다. 이 앱은 쓰지 않는다 (`docs/stack.md` 4.6).

운영용 프로젝트는 배포(B-19) 때 하나 더 만든다. 순서는 아래 "5. 배포 (B-19)".

E2E 테스트는 이 프로젝트를 쓰지 않는다 (2026-11-29 결정. PC에서 도는 로컬 DB를 쓴다). 그래서 테스트가 여기 넣어 둔 데이터를 지우는 일은 없다. 제목의 "E2E용"은 처음 결정의 이름이다.

### 3. 연결 주소를 `.env.local`에 넣기

Supabase 대시보드에서 방금 만든 프로젝트를 열고 Connect 창을 연다. 주소 두 개를 복사해 `.env.local`의 변수에 붙여 넣는다.

| `.env.local`의 변수 | 대시보드 Connect 창에서 복사할 값 | 누가 쓰나 |
|---|---|---|
| `DATABASE_URL` | Transaction pooler 주소 (포트 6543) | 앱 |
| `DATABASE_URL_SESSION` | Session pooler 주소 (포트 5432) | 마이그레이션과 시드 |

- 주소는 `postgresql://`로 시작한다. 통째로 복사한다.
- 주소 안에 비밀번호 자리 표시(`[YOUR-PASSWORD]` 같은 것)가 있으면 2번에서 정한 DB 비밀번호로 바꾼다.
- Direct connection 주소는 쓰지 않는다 (`docs/stack.md` 3.5).
- 이 주소에는 DB 비밀번호가 들어 있다. 채팅, 문서, 커밋에 붙여 넣지 않는다.

넣은 뒤 `pnpm db:check`를 돌려 두 줄 모두 `[성공]`이 나오면 끝이다. `[실패]`가 나오면 출력된 문구를 그대로 be에게 알려 준다(문구에 비밀번호는 들어 있지 않다).

### 4. Supabase 인증서 파일

DB에 접속할 때 "상대가 진짜 Supabase 서버인지"를 인증서로 확인한다. 그 확인에 쓰는 파일이다.

- **지금은 할 일이 없다.** 파일이 저장소의 `db/certs/supabase-ca.crt`에 커밋돼 있다 (Supabase Root 2021 CA, 만료 2031-04-26). 인증서는 누구에게나 공개된 파일이고 비밀 값이 아니다.
- 다시 받아야 하는 때: `pnpm db:check`가 인증서 오류(`SELF_SIGNED_CERT_IN_CHAIN` 등)로 실패할 때다. Supabase가 인증서를 바꾼 것이다.
- 받는 곳: Supabase 대시보드 > Project Settings > Database > SSL Configuration의 인증서 내려받기. 받은 파일(`prod-ca-2021.crt` 같은 이름)을 `db/certs/supabase-ca.crt`로 이름을 바꿔 덮어쓴다.
- 인증서 검증을 끄고 접속하는 방법은 두지 않았다.

### 5. 배포 (B-19)

폰에서 열 수 있게 Vercel(Hobby)에 올린다. 운영용 DB는 Supabase의 두 번째 프로젝트다. 순서대로 한다. 화면 이름은 2026-11-29에 Vercel·Supabase 공식 문서로 확인한 것이다. 화면이 다르면 그 단계에서 멈추고 be에게 알려 준다.

**시작하기 전에**: GitHub 저장소에 최신 커밋이 올라가 있어야 한다 (push는 리더십이 따로 맡긴다). `vercel.json`이 저장소에 있는지 본다.

#### 5-1. 운영용 Supabase 프로젝트 만들기

1. Supabase 대시보드에서 새 프로젝트를 만든다.
   - 리전: Northeast Asia (Seoul)
   - DB 비밀번호: 대시보드가 만들어 주는 값을 쓰고 비밀번호 관리자에 "집밥 운영용"처럼 개발용과 구분되는 이름으로 둔다. **개발용과 다른 값이어야 한다.**
   - 비밀번호에 영문·숫자 밖의 글자(`@ : / # ?` 등)가 있으면 아래 5-4의 주소에 넣을 때 문제가 생길 수 있다. 영문과 숫자만 든 값을 권한다.
   - 만드는 화면에 Data API 선택이 있으면 끈다.
2. 만든 직후 Data API를 끈다: 대시보드 왼쪽의 Integrations > Data API에서 **Enable Data API**를 끈다 (`docs/stack.md` 4.6). 만들 때 이미 껐으면 꺼져 있는지만 본다.
3. 대시보드 위쪽의 **Connect** 버튼을 눌러 창을 열어 둔다. 다음 단계에서 **Session pooler** 주소(포트 5432)와 **Transaction pooler** 주소(포트 6543)를 복사한다. Direct connection은 쓰지 않는다.

#### 5-2. 운영용 DB에 테이블과 시드 넣기

PC의 터미널에서 이 저장소 폴더로 가서 실행한다.

```bash
nvm use
pnpm db:prod:setup
```

1. 처음 줄에 개발용 프로젝트(`.env.local`)의 프로젝트 ref가 보인다.
2. 운영용 프로젝트 Connect 창의 **Session pooler** 주소를 복사해 붙여 넣고 Enter. 글자는 화면에 보이지 않는다.
3. 주소에 비밀번호 자리 표시(`[YOUR-PASSWORD]`)가 있으면 비밀번호를 따로 묻는다. 5-1의 운영용 비밀번호를 붙여 넣고 Enter. 이것도 보이지 않는다.
4. "대상 프로젝트"가 출력된다. 브라우저에서 운영용 프로젝트를 연 주소(`supabase.com/dashboard/project/` 뒤의 글자)와 같은지 보고, 같으면 `prod`를 치고 Enter.
5. `[성공] 마이그레이션: …`과 `[성공] 시드: … 재료 23개, 레시피 19개가 있습니다.`가 나오면 끝이다.

이 명령이 잘못된 DB에 쓰지 않게 막아 둔 것:

- 운영용 주소를 파일이나 환경 변수에서 읽지 않는다. 붙여 넣은 값은 화면, 파일, 셸 기록에 남지 않는다. 그래서 운영용 주소를 PC에 저장해 둘 곳이 없다 (비밀번호 관리자에만 둔다).
- `.env.local`을 불러오지 않는다. `.env.local`은 개발용 프로젝트가 어느 것인지 비교하는 데만 읽고, **붙여 넣은 주소가 개발용과 같은 프로젝트면 접속하지 않고 멈춘다.**
- Supabase 세션 모드 풀러 주소(`….pooler.supabase.com:5432`)만 받는다. Transaction pooler(6543), 직접 연결, 로컬 DB 주소는 거절한다.
- 대상 프로젝트를 보여 주고 `prod`를 직접 쳐야 진행한다. 다른 답이면 아무것도 바꾸지 않는다.
- 사람이 치는 터미널에서만 돈다. 에이전트나 다른 프로그램이 값을 흘려 넣어 실행할 수 없다.
- 서버 인증서를 검증한다 (`db/tls.ts`).

여러 번 실행해도 된다. 나중에 DB 구조가 바뀌어 새 마이그레이션이 생기면 운영용에도 이 명령으로 적용한다 (be가 언제 할지 알려 준다).

#### 5-2-1. 새 마이그레이션을 운영용에 적용하기 (v2)

v2 앱용 API를 운영에 올리기 전에 한 번 한다. 지금 운영에 적용할 것은 아래 열세 개다 (운영이 v1 상태, 곧 `0000`·`0001`까지 적용된 상태라고 보고 적었다. 출력의 숫자가 다르면 be에게 알려 준다).

| 파일 | 하는 일 | 데이터를 바꾸나 |
|---|---|---|
| `0002_disliked_ingredients` (B2-12) | 설정에 "싫어하는 재료" 문장 칸을 더한다 | 설정 줄의 문장이 빈 칸이면 시드 문장을 넣는다 |
| `0003_carb_fat` (B2-10) | 레시피에 탄수·지방 칸, 설정에 하루 탄수·지방 기준 칸(150 g / 50 g)을 더한다 | 아니오 (칸 기본값만) |
| `0004_seed_carb_fat` (B2-11) | 레시피에 "추정치인가" 칸을 더한다 | 시드 19개 중 끼니·이름이 그대로이고 값이 빈 레시피에 PO2-01 추정치를 넣는다. 심바가 추가한 레시피는 건드리지 않는다 |
| `0005_meal_ratings` (B2-13) | 먹은 뒤 평가 표를 더한다 | 아니오 |
| `0006_ai_unlock_failures` (B2-16) | AI 잠금 풀기의 틀린 시도 기록 표를 더한다 (v3 `0025`가 지운다) | 아니오 |
| `0007_ingredient_nutrition` (B2-26) | 재료에 기준 분량당 영양 네 칸과 출처 칸을 더한다 | 아니오 |
| `0008_seed_ingredient_nutrition` (B2-28) | — | 단위가 있는 시드 재료 18개의 영양 값과 출처를 `docs/v2-nutrition.md` 9장 값으로 맞춘다 (덮어씀. 이 18개는 앱에서 바꾸는 길이 없다). 심바가 추가한 재료와 레시피 값은 건드리지 않는다 |
| `0009_remembered_meals` (B2-31) | 기억해 둔 일정 표를 더한다 | 아니오 |
| `0010_ingredient_coupang_products` (B2-23) | 재료별 쿠팡 상품 표를 더한다 | 아니오 |
| `0011_plan_disliked_not_excluded` (B2-15) | 식단 표에 "싫어하는 재료를 빼지 못함" 칸을 더한다 | 아니오 (기존 식단은 값 없음) |
| `0012_settings_rating_reminders` (B2-35) | 설정에 평가 요청 알림의 켜짐·시각 칸 4개를 더한다 | 아니오 (처음 값 점심 14:00·저녁 21:00, 켜짐) |
| `0013_recipe_idempotency_keys` (레시피 추가 다시 보내기) | 레시피 추가의 Idempotency-Key 표를 더한다 | 아니오 |
| `0014_recipe_steps` (B-5, B2-36) | 레시피에 "만드는 법"(조리 순서·메모, 2,000자) 칸을 더한다 | 아니오 (기존 레시피는 없음) |

**순서: 운영용 DB에 먼저 적용하고, 그다음 push(배포)한다.** 새 칸에는 기본값이 있어서 지금 운영 중인 코드는 칸·표가 생겨도 그대로 돈다. 반대로 새 코드가 먼저 배포되면 웹 식단 화면과 앱용 API가 없는 칸·표를 읽다 실패한다.

1. **(시작 전 확인) 시드 레시피 이름을 고친 적이 있는지 본다.** `pnpm db:prod:setup`은 마이그레이션 뒤에 시드도 넣는데, 시드는 "같은 끼니에 같은 이름의 레시피가 없으면 넣는다"로 판단한다. 그래서 운영에서 시드 레시피 19개 중 하나의 **이름을 고쳤다면 원래 이름의 레시피가 하나 더 생긴다.** Supabase 대시보드에서 **운영용** 프로젝트의 Table Editor → `recipes` 표를 열어 시드 레시피 19개의 이름(`db/seed/recipes.ts`)이 끼니와 함께 모두 그대로 있는지 본다 (심바가 추가한 레시피는 상관없다). 이름을 고친 레시피가 있으면 **실행하지 말고 be에게 알려 준다** (마이그레이션만 적용하는 명령을 따로 만든다).
2. 5-2와 같이 `nvm use` → `pnpm db:prod:setup`을 실행하고, 주소·비밀번호를 붙여 넣고, 대상 프로젝트를 확인한 뒤 `prod`를 친다.
3. 출력이 다음과 같으면 끝이다.
   - `[성공] 마이그레이션: 새로 적용 13개, 지금까지 적용 15개` (`0013`까지 적용한 운영 DB라면 `새로 적용 1개, 지금까지 적용 15개`)
   - `[성공] 시드: 새로 넣은 재료 0개, 레시피 0개, 설정 기본값 이미 있음. …`
   - 시드 줄의 "새로 넣은" 숫자가 0이 아니면 1번에서 말한 경우다. 그 줄을 그대로 be에게 알려 준다. "새로 적용 0개"면 이미 적용된 것이다 (다시 돌려도 바뀌는 것이 없다).
4. (확인) 운영용 Table Editor에서
   - `settings` 표: `disliked_ingredients`가 "김치·양파·마늘·김을 제외한 대부분의 채소. (숙주는 기존 플랜에서 차돌박이 볶음용으로 써 왔으므로 예외)", `daily_carb_g` 150, `daily_fat_g` 50. 칼로리·단백질·치팅 칸은 전과 같다.
   - `recipes` 표: 시드 19개에 `carb_g`·`fat_g` 값이 있고 `carb_fat_estimated`가 true. 심바가 추가한 레시피는 비어 있고 false.
   - `meal_ratings`, `ai_unlock_failures`, `remembered_meals`, `ingredient_coupang_products` 표가 있다 (비어 있음).
   - `ingredients` 표: 단위가 있는 18개에 `nutrition_kcal` 등 네 칸과 `nutrition_source`가 차 있고, 단위가 없는 5개는 비어 있다.
5. 그다음 push한다 (Vercel이 새 코드를 배포한다). AI 서비스 키(9번)도 이때 함께 넣는다 (v2 때는 AI 잠금 코드도 넣었다. v3 B3-13에서 지웠다). 이 배포부터 일요일 초안 예약 작업(`/api/cron/sunday-draft`, 일요일 한국 15시대)이 돈다.

다시 돌려도 안전한 이유: 마이그레이션은 기록 표(`drizzle.__drizzle_migrations`)를 보고 아직 적용하지 않은 파일만 적용한다. 시드는 없는 것만 넣고(재료는 이름, 레시피는 끼니+이름, 설정은 줄이 있으면 건드리지 않음), 앱에서 고친 칼로리·검색어·설정 값을 되돌리지 않는다. `0002`의 문장 넣기와 `0004`의 값 넣기는 빈 칸만 채우므로, 심바가 앱에서 고친 값을 덮어쓰지 않는다. `0008`은 시드 재료 18개의 영양 값을 늘 같은 값으로 덮어쓴다 (앱에서 바꾸는 길이 없는 값이라 지울 것이 없다).

#### 5-2-2. 데이터 백업과 복원 (B-20)

운영 데이터(식단·평가·레시피·설정·쿠팡 상품 등 우리 앱의 표 전부)를 이 PC에 파일로 남긴다. pg_dump 없이 돈다 (`db/backup/backup-data.ts`: Postgres가 표를 JSON으로 내보내고, 복원도 Postgres가 그 JSON을 그대로 넣는다. 숫자·날짜·배열이 바뀌지 않는다).

**권장 주기: 매주 일요일, 다음 주 식단을 확정한 뒤 한 번.** 그 밖에 운영 마이그레이션(5-2-1) 직전과, 레시피를 많이 고친 날에도 한다.

**백업** (운영, 심바가 직접):

```bash
nvm use
pnpm db:prod:backup
```

1. 5-2와 같이 Session pooler 주소(와 비밀번호)를 붙여 넣고, 대상 프로젝트를 확인한 뒤 `prod`를 친다. 이 명령은 **읽기만 한다**.
2. `[성공] 백업: /Users/<나>/jipbap-backups/prod-2026-12-06_210512` 같은 줄과 행 수(레시피·식단·평가 …)가 나오면 끝이다.
3. 폴더는 저장소 밖(`~/jipbap-backups/`)이고 본인만 읽을 수 있다(폴더 0700, 파일 0600). 주소·비밀번호는 저장하지 않는다. 다른 곳(외장 디스크·iCloud 등)에 한 벌 더 두면 PC가 망가져도 남는다. 몇 주치만 두고 오래된 것은 지워도 된다.

**백업 확인: 개발용 DB에 넣어 보기** (백업이 실제로 복원되는지 가끔 본다. 개발용 DB의 데이터는 그 백업으로 바뀐다):

```bash
pnpm db:restore:dev ~/jipbap-backups/prod-2026-12-06_210512 --yes
```

- `[성공] 복원: … (모든 표의 행 수가 백업과 같음)`이 나오면 그 백업은 쓸 수 있다. `pnpm dev`로 화면을 열어 식단·레시피가 보이는지 본다.
- 바꾸기 전에 개발용 DB의 지금 상태를 `~/jipbap-backups/dev-before-restore-…`에 먼저 남긴다. 되돌리려면 그 폴더로 같은 명령을 다시 한다.
- 개발용 DB의 마이그레이션이 백업과 다르면(`마이그레이션 상태가 백업과 다릅니다`) 먼저 `pnpm db:migrate`로 맞춘다. 개발용 DB만 백업하려면 `pnpm db:backup`.

**복원** (운영 데이터가 망가졌을 때. 되도록 be와 함께):

```bash
pnpm db:prod:restore ~/jipbap-backups/prod-2026-12-06_210512
```

1. 넣을 백업의 만든 시각과 행 수가 먼저 보인다. 맞는 백업인지 본다.
2. 5-2와 같이 주소를 붙여 넣고 `prod`를 친다.
3. **운영의 지금 상태를 먼저 백업한다** (`~/jipbap-backups/prod-before-restore-…`). 그다음 `restore`를 쳐야 바꾼다. 운영의 지금 데이터는 백업 때로 통째로 바뀐다 (백업 뒤에 넣은 평가·식단은 사라진다).
4. 바꾸는 일은 한 트랜잭션이라 중간에 실패하면 아무것도 바뀌지 않는다. 운영의 마이그레이션이 백업과 다르면 바꾸지 않고 멈춘다 (be에게 알린다).
5. **지운 계정은 복원 뒤에도 지워져 있다** (v3 B3-15, 처리방침). 계정을 지울 때 번호만 `deleted_accounts`에 90일 남기고, 복원은 끝나기 전에 그 번호의 계정을 다시 지운다(같은 트랜잭션). 그래서 백업 뒤에 탈퇴한 사람의 데이터가 되살아나지 않는다.
6. **마이그레이션 B 이전 백업은 C 뒤 DB에 그대로 복원할 수 없다** (v3). B 전 백업에는 사용자 표와 주인 칸이 없거나 비어 있고, C 뒤 DB는 주인 칸이 빈칸 금지다. 위 4번의 마이그레이션 검사가 먼저 막는다. 그런 백업이 필요하면 be가 따로 옮긴다.

#### 5-3. Vercel에서 GitHub 저장소 가져오기

1. Vercel 대시보드 오른쪽 위의 **New Project**를 누른다. GitHub 저장소 목록에서 이 저장소의 **Import**를 누른다.
2. 설정 화면에서
   - Framework Preset: Next.js (자동으로 잡힌다)
   - Root Directory: 그대로 (저장소 맨 위)
   - Build and Output Settings: 바꾸지 않는다
   - Environment Variables: **여기서는 넣지 않는다.** 이 화면에서는 어느 환경(Production, Preview)에 들어가는지 고르기 어렵다. 5-4에서 넣는다.
3. **Deploy**를 누른다. 첫 배포는 빌드가 성공해도 식단 화면이 DB 오류로 열릴 수 있다. DB 주소를 아직 넣지 않았기 때문이고 5-4 뒤에 다시 배포하면 된다. 빌드 자체가 실패하면 빌드 로그의 마지막 오류 줄을 be에게 알려 준다.

운영 브랜치는 `main`이다 (Vercel 기본값). `main`에 push하면 운영 배포가 된다.

#### 5-4. 프로젝트 설정 (Settings)

프로젝트를 열고 왼쪽 **Settings**에서 한다.

| 어디 | 무엇을 | 왜 |
|---|---|---|
| **Environment Variables** | 맨 위의 **Enable access to System Environment Variables**를 켠다 (켜져 있으면 그대로) | B-19 6번. 앱이 "Vercel에서 돈다"는 것을 `VERCEL` 변수로 알아야 테스트용 날짜 고정(`E2E_TODAY`)을 무시한다 (B-21 2번) |
| **Environment Variables** | `DATABASE_URL`을 **두 번** 추가한다. 이름은 같고 환경과 값이 다르다. Type은 둘 다 **Secret**. 아래 "`DATABASE_URL` 두 개 넣기"를 따른다 | 앱이 읽는 주소는 이것 하나다. 운영 배포(Production)는 운영용 DB를, 미리보기 배포(Preview)는 개발용 DB를 쓴다 (`docs/stack.md` 3.12, 심바 결정 2026-11-29). Preview에 운영 주소가 들어가면 시험 중인 코드가 운영 데이터를 바꾼다 |
| **Environment Variables** | 목록에 `E2E_TODAY`가 **없는지** 본다. 넣지 않는다 | B-19 6번. 테스트 전용 값이다 |
| **Environment Variables** | `DATABASE_URL_SESSION`은 넣지 않는다 | 앱은 이 변수를 읽지 않는다. 마이그레이션과 시드는 PC에서 5-2로 한다. 쓰지 않는 비밀을 늘리지 않는다 |
| **Functions** | **Function Regions**를 Seoul(`icn1`)로 맞춘다 | 실제 리전은 저장소의 `vercel.json`(`regions: ["icn1"]`)이 배포마다 정한다. Vercel 문서는 이 값이 Project Settings의 Function Region을 "덮어쓴다"고만 적고, 대시보드 화면이 이 값을 보여 준다고는 적지 않는다. 그래서 대시보드에는 새 프로젝트 기본값(Washington, D.C. `iad1`)이 보일 수 있다 (2026-11-29 첫 배포에서 그랬다). 헷갈리지 않게 대시보드도 Seoul로 맞춰 둔다. 실제로 어디서 도는지는 런타임 로그의 리전으로 본다. DB(Supabase 서울)와 같은 곳에서 돌게 하려는 것이다 (`docs/stack.md` 3.12) |
| **Build and Deployment** | **Node.js Version**은 손대지 않는다 | `package.json`의 `engines`(26.x)가 이 설정보다 우선한다 |
| **Deployment Protection** | 기본값(Standard Protection) 그대로 둔다 | 운영 주소(`….vercel.app`)는 로그인 없이 열린다. 배포마다 생기는 개별 주소와 미리보기만 Vercel 로그인을 요구한다. 이 앱의 접근 제한 없음(Q12)과 맞는다 |

**`DATABASE_URL` 두 개 넣기** (헷갈리기 쉬우니 하나씩 넣고 저장한다)

| 순서 | 환경 체크 | 값을 복사할 Supabase 프로젝트 | 복사할 주소 | 비밀번호 자리에 넣을 것 |
|---|---|---|---|---|
| 1 | **Production만** (Preview, Development 끔) | **운영용** 프로젝트 (5-1에서 만든 것) | Connect 창의 Transaction pooler (포트 6543) | 운영용 비밀번호 |
| 2 | **Preview만** (Production, Development 끔) | **개발용** 프로젝트 (`.env.local`에 넣은 것) | Connect 창의 Transaction pooler (포트 6543). `.env.local`의 `DATABASE_URL` 값과 같다 | 개발용 비밀번호 |

- Supabase 대시보드 왼쪽 위의 프로젝트 이름으로 지금 어느 프로젝트의 Connect 창인지 확인하고 복사한다. 브라우저 주소의 `/project/` 뒤 글자가 5-2에서 출력된 "대상 프로젝트"와 같으면 운영용이다.
- 저장한 뒤 목록에서 `DATABASE_URL` 두 줄이 각각 Production, Preview로 표시되는지 본다. 한 줄에 Production과 Preview가 함께 붙어 있으면 잘못 넣은 것이다. 지우고 다시 넣는다.
- Development 환경에는 넣지 않는다. PC의 개발 서버는 `.env.local`을 쓴다.

`CRON_SECRET`은 지금 넣지 않는다 (아래 6에서 한다).

다 넣었으면 **Deployments**에서 가장 최근 배포의 점 세 개 메뉴 > **Redeploy**를 누른다. 환경 변수는 새 배포부터 적용된다.

#### 5-5. 배포 뒤 확인

운영 주소는 프로젝트 첫 화면(Overview)의 **Domains**에 보이는 주소다: **https://jipbap.vercel.app/** (공개해도 되는 주소다. T8). 배포 목록의 긴 주소(배포마다 다른 것, `jipbap-<글자>-<팀>.vercel.app` 모양)는 Vercel 로그인을 요구하므로 쓰지 않는다. 이 주소에 curl을 보내면 `302`로 `vercel.com/sso-api`로 넘어가고, 그 응답에도 `x-robots-tag: noindex`가 붙어 있다. 이건 Vercel 로그인 화면이 붙인 것이라 아래 3번의 확인이 되지 않는다 (2026-11-29 확인).

1. **폰에서 열린다 (B-19 1번)**: 폰 브라우저로 운영 주소를 연다. 로그인이나 비밀번호 없이 이번 주 식단 화면이 나온다.
2. **운영용 DB를 쓴다 (B-19 3번)**: 폰에서 이번 주 식단을 새로 짠다(또는 확정한다). 그다음 Supabase 대시보드에서 **운영용** 프로젝트의 Table Editor를 열어 `weekly_plans` 표에 이번 주 월요일 날짜의 줄이 생겼는지 본다. 개발용 프로젝트의 같은 표에는 그 줄이 생기지 않는다.
3. **검색 엔진 제외 (B-19 5번)**: PC 터미널에서 (운영 주소를 넣어서)

   ```bash
   curl -sI https://jipbap.vercel.app/ | grep -i x-robots-tag
   curl -s https://jipbap.vercel.app/ | grep -o '<meta name="robots"[^>]*>'
   curl -s https://jipbap.vercel.app/robots.txt
   ```

   첫 명령은 `x-robots-tag: noindex, nofollow`, 둘째 명령은 `content="noindex, nofollow"`가 든 `<meta name="robots" …>` 줄을 출력해야 한다. `robots.txt`에는 `Disallow: /`가 없어야 한다. 2026-11-29 첫 배포에서 셋 다 맞았다 (`robots.txt`는 `User-Agent: *` / `Allow: /`).
4. **설정 (B-19 6번)**: 5-4 표의 첫 줄(시스템 환경 변수 켜짐)과 셋째 줄(`E2E_TODAY` 없음) 상태 그대로인지, `DATABASE_URL`이 Production(운영용)과 Preview(개발용) 두 줄인지 한 번 더 본다.
5. **빌드 로그**: Deployments > 그 배포 > Build Logs에서 Node.js 26과 pnpm 12가 쓰였는지 본다. 런타임 로그(Logs 탭)에는 pnpm이 나오지 않는다. pnpm은 빌드 때 의존성 설치에만 쓰여서 빌드 로그에만 남는다 (Vercel 문서 Package Managers: "Check build logs to see which version is used"). 설치 단계 근처의 `pnpm` 줄을 찾는다. 다른 버전이면 be에게 알려 준다 (아래 "배포에서 아직 확인하지 못한 것").

런타임 로그에 보이는 `[tls-profile] applied 'aws' -> /var/runtime/tls-profiles/…` 줄은 Vercel 함수 런타임이 찍는 것이다. 이 저장소의 코드에는 그 글자가 없고, DB 인증서 처리(`db/tls.ts`)는 로그를 남기지 않는다. 오류가 아니고 무시해도 된다.

#### 5-6. 배포 전후 점검과 되돌리기 (B2-24 6번, 웹 화면 걷어내기)

배포가 앱용 API·예약 작업·AI 입구를 바꾸지 않았는지 점검 목록으로 본다 (`scripts/deploy-check/check.ts`). **읽기만 한다**: 운영 데이터를 바꾸는 요청은 보내지 않고, 대화 입력은 잠금을 풀지 않은 403만 보므로 AI도 부르지 않는다. 예약 작업은 비밀 값 없이 불러 401로 막히는지만 본다. 모든 응답의 `X-Robots-Tag: noindex`도 함께 본다.

**웹 화면 걷어내기(B2-24·F2-30) 순서**

1. 걷어내기 **직전 커밋**까지 push해 배포한 뒤(그 커밋 해시는 F2-30 상태 줄), 같은 날 점검해 둔다:
   ```bash
   node scripts/deploy-check/check.ts --out ~/jipbap-backups/deploy-check-before.json
   ```
2. 걷어낸 커밋을 push하고 배포가 끝나면(GitHub 커밋 옆 Vercel 표시가 성공), 같은 날 다시 돌려 비교한다:
   ```bash
   node scripts/deploy-check/check.ts --out ~/jipbap-backups/deploy-check-after.json --compare ~/jipbap-backups/deploy-check-before.json
   ```
   `비교: … 모두 같음`이면 된다. 첫 화면(`/`)은 안내 화면으로 바뀌는 것이 정상이라 상태 코드(200)와 noindex만 비교한다.
3. 예약 작업 두 개(`/api/cron/wake-db`, `/api/cron/sunday-draft`)가 Vercel 프로젝트 > Settings > Cron Jobs에 그대로 있는지 보고, 다음 실행(DB 깨우기는 매일, 초안은 일요일 15시대) 뒤 View Logs에 성공 줄이 있는지 본다 (6-2, 9-4).
4. 앱(TestFlight)과 Chrome 확장을 한 번 써 본다 (F2-30 3번).

**되돌리기** (걷어낸 배포에 문제가 있을 때. 웹 화면만 지운 것이라 DB는 건드리지 않는다):

- 바로 되돌리기: Vercel 프로젝트 > Deployments에서 걷어내기 **직전 배포**를 찾아 `…` > **Promote to Production**(또는 Instant Rollback)을 누른다. 코드·DB를 바꾸지 않고 몇 초 안에 그 배포가 운영 주소로 돌아온다.
- 저장소도 되돌리기: be에게 알린다. be가 걷어낸 커밋을 `git revert`로 되돌리는 커밋을 만들어 push한다 (이력을 지우지 않는다). 되돌린 뒤 위 2번을 다시 돌려 `before`와 같은지 본다.
- 마이그레이션은 걷어내기에 없으므로 DB를 되돌릴 일은 없다. 그래도 DB가 이상하면 5-2-2의 백업으로 복원한다.

#### 5-7. 운영 자동화: 검사 → 백업 → 마이그레이션 → 배포 (GitHub Actions)

`.github/workflows/pipeline.yml`이 돈다. 설계는 `docs/ops-automation-design.md`, 켜는 순서(심바)는 `docs/ops-setup-simba.md`에 있다.

- **모든 push·PR**: 표준 검사(`scripts/clean-check/check.ts --here`)를 root·mobile·extension 세 작업으로 돌린다. 비밀은 쓰지 않는다.
- **수동 실행 (staging)**: Actions > pipeline > Run workflow. 개발용 DB에 plan → 백업(age 암호화) → 마이그레이션·시드를 시험한다. 배포는 하지 않는다.
- **main push (production)**: 저장소 변수 `JIPBAP_PIPELINE_PRODUCTION`이 `on`일 때만 운영 단계가 돈다. 순서는 검사 → plan(파괴적 SQL은 경고만) → 백업 → 마이그레이션·시드 → Vercel 배포 훅 → 배포 점검(`deploy-check --strict`, 로그인 스모크 `--read-only`)이다. 사람 승인 없이 이어서 돌고, 앞 단계가 실패하면 뒤 단계는 하지 않는다.
  - 멈추면 실패 메일이 오고, 저장소에 이슈 `파이프라인 멈춤 …`이 열린다.
- **켜진 뒤에는 5-2의 사람 setup과 5-6의 손 점검이 평소에는 필요 없다.**
  - 큰 배포의 전후 본문 비교(`--compare`)만 지금처럼 맥에서 돌린다.
  - 켜기 전에는 5-2·5-6 그대로다.
- **백업 받기와 복원**: 실행 화면의 Artifacts에서 `production-<시각>-<커밋>.tar.gz.age`를 받는다 (90일 보관. 수동 시험 실행은 `staging-…`).
  1. `age -d -i ~/jipbap-backups/age-key.txt <파일> | tar -xz -C ~/jipbap-backups`로 푼다 (비밀 키는 심바만 가진다).
  2. 그 폴더를 `pnpm db:restore:dev <폴더> --yes`(개발용에 넣어 보기) 또는 `pnpm db:prod:restore <폴더>`(운영, 심바, 터미널)에 넘긴다.
- **코드 되돌리기**는 5-6과 같다: Vercel에서 이전 배포를 Promote to Production 한다. 그다음 `git revert` 커밋을 push하면 다시 정상 순서로 돈다.
- 에이전트는 운영 DB 비밀을 보지 않고 운영 DB에 직접 접속하지 않는다. 운영 DB에 쓰는 것은 main push 뒤의 CI뿐이다. 그래서 push는 지금처럼 리더십·심바가 정할 때만 한다.

#### 5-8. 처리방침 페이지 (F3-12)

- 주소: `https://jipbap.vercel.app/privacy`. 로그인 없이 열린다. 사이트 전체의 검색 엔진 제외(noindex)를 그대로 따른다. 안내 화면(`/`) 아래에 링크가 있다.
- 본문은 `docs/privacy-policy.md`의 `## 게시하는 본문` 줄 **아래만** 빌드 때 읽어 그린다 (`app/privacy/page.tsx`, `data/privacy-policy.ts`). 그 위의 "문서 관리" 부분은 게시하지 않는다.
- **문서를 고치면 다음 배포에 페이지가 따라 바뀐다.** 문서와 페이지가 따로 놀지 않는다. 고친 커밋이 main에 push되면 파이프라인(5-7)이 배포한다.
- 본문에 `〔…〕` 빈칸이 **하나라도 남아 있으면 404**다. 빈칸 상태로 게시하지 않으려는 장치다 (`domain/privacy-policy.test.ts`).
- 본문에 쓸 수 있는 마크다운은 제목(`#`·`###`), 문단, `- ` 목록, 표, `**굵게**`뿐이다 (`domain/simple-markdown.ts`). 링크·코드·번호 목록·들여쓴 목록이 들어가면 테스트와 빌드가 실패한다. 주소는 글자 그대로 쓴다.
- 본문 끝의 시행일 버전은 서버의 동의 버전(`TERMS_VERSION`)과 같아야 한다 (테스트가 본다).

#### 5-9. 앱 안 쿠팡 화면이 안 될 때 돌아가는 길 (F3-54 5번)

앱 안 쿠팡 화면(웹뷰)은 15/15 빌드에서 처음 돈다. 앱 안에서 그 회가 멈추면 장보기 품목의 쿠팡 버튼으로 직접 담으면 된다. 웹뷰를 아예 쓰지 않게 하려면 **빌드 없이 서버만으로** 끈다.

1. 앱 설정의 승인 화면에서 **내 줄의 "쿠팡 자동 담기" 스위치를 끈다.**
2. 앱을 다시 앞으로 가져오거나 장보기를 당겨서 새로 고친다. 그 아이폰에서 "모두 담기"·"쿠팡 상품 저장"·"저장한 상품 바꾸기"가 사라지고 품목의 쿠팡 버튼(검색·저장한 상품 열기)만 남는다.
3. 다시 쓰려면 같은 스위치를 켠다. 위험 안내 동의는 다시 묻지 않는다(전에 동의한 버전 그대로).

대가:
- **PC 확장 연결이 끝난다** (PC 확장을 걷어내기(라-4) 전까지, F3-42 2번). 다시 켠 뒤 PC에서 쓰려면 연결 코드를 다시 받는다.
- **꺼 둔 동안 상품을 저장할 수 없다** (저장 입구가 앱 안 쿠팡 화면이라). 이미 저장한 상품 열기는 된다.

#### 배포에서 아직 확인하지 못한 것

- **pnpm 버전**: 확인됨 (2026-11-29 첫 배포). 빌드 로그에 "Detected `pnpm-lock.yaml` version 9 generated by pnpm@12.x from package.json#packageManager pnpm@12.23.0"이 찍혔다. Corepack을 켜지 않아도 Vercel이 `packageManager`를 읽어 pnpm 12로 설치한다. 할 일 없음.
- **인증서 파일이 함수에 실리는지**: 로컬 `pnpm build`의 파일 목록(`.next/server/app/(plan)/page.js.nft.json`)에 `db/certs/supabase-ca.crt`가 들어 있는 것까지 확인했다. Vercel에서 실제로 읽히는지는 5-5의 1·2번(화면이 DB를 읽음)으로 확인된다. 인증서 오류(`SELF_SIGNED_CERT_IN_CHAIN`, "인증서 파일이 없습니다")가 함수 로그에 나오면 be에게 알려 준다.

### 6. DB를 깨우는 예약 작업 (B-22)

Supabase 무료 프로젝트는 7일 동안 DB 활동이 적으면 일시 정지된다. 정지되면 앱이 오류 화면으로 열린다. 이를 줄이려고 Vercel의 예약 실행(Cron Jobs)이 **하루 한 번** 이 앱의 `/api/cron/wake-db`를 부르고, 그 주소가 운영용 DB의 표 두 개(`settings`, `recipes`)에서 한 줄씩 읽는다. 데이터는 바꾸지 않는다 (`docs/stack.md` T9).

- 시각: 매일 **한국 시간 12:00~12:59 사이 어딘가** (`vercel.json`의 `"0 3 * * *"`, Vercel의 식은 UTC 기준이다). Hobby 요금제는 하루 1회까지이고, 지정한 시의 0~59분 사이에 실행된다.
- 운영 배포(Production)에서만 돈다. 미리보기(Preview) 배포와 PC의 개발 서버에서는 돌지 않는다. 개발용 DB는 깨우지 않는다.
- 실패해도 Vercel은 다시 시도하지 않는다. 하루 쯤 빠져도 괜찮다.
- **효과는 보장되지 않는다.** 이 질의가 Supabase의 "활동"으로 세어지는지 공식 확인이 없다. 아래 6-3의 경고 메일이 마지막 안전망이다.

#### 6-1. `CRON_SECRET` 넣기 (한 번만)

이 주소는 비밀 값 `CRON_SECRET`을 아는 요청만 받는다. Vercel은 예약 작업을 부를 때 이 값을 자동으로 실어 보낸다 (`Authorization: Bearer <값>`). 값이 없거나 틀리면 주소가 `401`로 거절하고 DB에 질의하지 않는다.

1. 무작위 값을 만든다. PC 터미널에서

   ```bash
   openssl rand -hex 32
   ```

   영문 소문자와 숫자 64글자가 나온다 (Vercel 문서는 16글자 이상, 헤더에 넣을 수 있는 글자만 권한다). 이 값을 비밀번호 관리자에 "집밥 CRON_SECRET"으로 둔다. Secret으로 넣으면 Vercel이 다시 보여 주지 않는다. 채팅이나 파일에 붙여 넣지 않는다.
2. Vercel 프로젝트 > **Settings** > **Environment Variables**에서 새 변수를 추가한다.
   - Key: `CRON_SECRET`
   - Value: 1번의 값. 붙여 넣을 때 앞뒤 공백이나 줄바꿈이 들어가지 않게 한다 (들어가면 모든 실행이 `401`이 된다).
   - Environments: **Production만** (Preview, Development 끔)
   - Type: **Secret**
3. 저장한다. 환경 변수는 **새 배포부터** 적용된다. 이 기능이 든 커밋이 `main`에 push돼 배포되면 그 배포에 들어간다. 이미 배포된 뒤에 값을 넣었으면 **Deployments**에서 가장 최근 배포의 점 세 개 메뉴 > **Redeploy**를 누른다.

값을 바꾸고 싶으면 같은 화면에서 값을 고치고 다시 배포한다. 배포 전까지는 Vercel이 옛 값을 보내고 앱도 옛 값을 읽으므로 그사이에도 실패하지 않는다.

#### 6-2. 배포 뒤 확인 (B-22 1번, 4번)

1. **등록됐는지**: Vercel 프로젝트 왼쪽 사이드바의 **Schedules** > **Cron Jobs** 탭에 `/api/cron/wake-db`, 일정 `0 3 * * *` 한 줄이 보인다. 목록에 없으면 be에게 알려 준다.
   - 이 화면의 **Disable Cron Jobs** 버튼은 누르지 않는다. 누르면 다시 켤 때까지 계속 꺼져 있다.
   - 이 화면 위쪽에 "Cron Jobs는 legacy이고 Schedules로 옮겨진다"는 안내가 보일 수 있다. 지금은 옮기지 않는다 (be가 따로 검토한다).
2. **돌았는지**: 배포한 다음 날(또는 그날) **한국 시간 12:00~12:59** 실행이 지난 뒤 **1시간 안에** 같은 화면에서 그 줄의 **View Logs**를 누른다. Hobby 요금제의 로그는 1시간만 남는다. 13시 전후에 보면 된다.
   - 성공이면 `/api/cron/wake-db` 요청이 상태 `200`으로 있고, 메시지에 `[DB 깨우기] 성공: settings, recipes`가 있다.
   - `401`이면 `CRON_SECRET`이 Production에 없거나, 값을 넣은 뒤 다시 배포하지 않았거나, 값에 공백이 섞인 것이다. 6-1을 다시 본다.
   - `500`이면 DB 질의가 실패한 것이다. 로그의 `[DB 깨우기] 질의가 실패했습니다` 아래 오류 줄을 be에게 알려 준다 (그 줄에 비밀 값은 없다).
   - 로그를 놓쳤으면 다음 날 같은 시각에 다시 본다.

브라우저나 curl로 운영 주소의 `/api/cron/wake-db`를 직접 열면 `401`이 나온다. 정상이다 (비밀 값을 보내지 않았으니까).

#### 6-3. Supabase 경고 메일이 왔을 때

Supabase는 일시 정지 약 1주 전에 경고 메일을 보낸다 (1번에서 가입한 메일 주소로).

1. Supabase 대시보드에 로그인해 **운영용** 프로젝트를 연다. 프로젝트를 여는 것으로 충분한지는 공식 문서에 없으니, 폰에서 앱을 한 번 열어 식단 화면을 띄운다.
2. 이미 정지됐으면 프로젝트 화면의 **Resume project**를 누른다. 다시 켜지는 데 걸리는 시간은 문서에 없다. 켜진 뒤 앱을 열어 식단 화면이 나오는지 본다.
3. **리더십에 보고한다.** 경고 메일이 왔다는 것은 이 예약 작업이 효과가 없었다는 뜻이다. 대비책(Supabase Pro로 올리기 등, `docs/stack.md` T9의 다)을 다시 정해야 한다.

### 7. 앱용 API 요청 제한 (B2-01)

v2부터 iOS 앱과 쿠팡 확장이 부르는 JSON API가 `/api/` 아래에 열린다 (`docs/api-v2.md`). 로그인이 없어 주소를 아는 누구나 부를 수 있다. 누가 이 주소를 반복해서 부르면 Hobby 요금제의 **월 함수 호출 100만 회**가 바닥나 웹·앱·예약 작업이 **최대 30일 멈출 수 있다.** Vercel 방화벽(WAF)의 요청 제한 규칙 하나로 이를 늦춘다. 방화벽은 함수가 돌기 전에 끊으므로 끊긴 요청은 함수 호출 수에 들어가지 않는다. 코드와 비용은 없다 (Hobby는 규칙 1개, 허용 요청 100만 회 포함).

- 값: **IP 하나당 60초에 120회**, `/api/cron/`은 제외 (`docs/api-v2.md` 8.2, 2026-11-29 심바 컨펌). 심바 혼자 쓰는 양의 수십 배라 정상 사용에는 걸리지 않는다.
- 언제: **앱용 API가 든 배포(B2-01 커밋)가 운영에 나간 뒤 아무 때나.** 규칙은 배포 없이 바로 적용된다. 앱을 TestFlight로 쓰기 전에는 만들어 둔다. v3에서는 **앱 제출(F3-11) 전에 한 번** 한다 (decisions 485행, SB3-04 8번).
- 한계: IP를 바꿔 가며 부르는 공격은 못 막는다. 데이터를 지키는 장치가 아니다.
- 동작은 **Too Many Requests (429)**를 고른다. **Deny는 403이라 고르지 않는다** (Vercel 문서 "WAF Rate Limiting", 2026-08-28판). Log로 하루 지켜본 뒤 바꾸는 두 번 손작업은 하지 않는다 (decisions 486행).

#### 7-1. 규칙이 있는지 보고, 없으면 처음부터 429로 만들기

0. 규칙이 있는지부터 본다. Vercel 대시보드에서 집밥 프로젝트를 열고 왼쪽 사이드바의 **Firewall**을 누른 뒤 오른쪽 위 **Configure**를 누른다. 규칙 목록에 `앱 API 요청 제한`이 **있으면 7-2로**, **없으면 아래 1번부터**.
1. **+ New Rule**을 누른다. (화면에 따라 **⋯** > **Configure**, **Add New...** > **Rule**로 보일 수 있다.)
2. 이름: `앱 API 요청 제한`
3. **Configure** 칸의 **If** 조건 두 줄을 **AND**로 잇는다.
   - **Request Path** / **Starts with** / `/api/`
   - **Request Path** / **Does not start with** / `/api/cron/` (예약 작업이 막히지 않게. Vercel 문서가 예약 작업 경로를 이렇게 빼라고 안내한다)
4. **Then**에서 **Rate Limit**을 고른다. 처음이면 **Rate Limiting Pricing** 안내 창이 뜨는데 **Continue**를 누른다.
5. 방식은 **Fixed Window**, **Time Window** `60s`, **Request Limit** `120`, 세는 기준(key)은 **IP**.
6. 한도를 넘었을 때의 동작은 **Too Many Requests (429)**를 고른다 (문서상 기본값이다). **Log**나 **Deny**(403)는 고르지 않는다.
7. **Save Rule** → 오른쪽 위 **Review Changes** → **Publish**.
8. 7-2의 3번(확인)으로 간다.

#### 7-2. 규칙이 이미 있으면 동작만 429로 바꾸기, 그리고 확인

1. **Firewall** 첫 화면의 트래픽 묶음 내림 목록에서 이 규칙을 골라 걸린 요청이 있는지 본다. 심바의 사용으로 걸린 기록이 있으면 be에게 알려 준다 (값을 다시 정한다).
2. **Configure**에서 이 규칙을 열어 동작을 **Too Many Requests (429)**로 바꾸고 **Save Rule** → **Review Changes** → **Publish**. 이미 429면 그대로 둔다. (이미 있는 규칙을 여는 정확한 방법과 동작 칸 자리는 문서에 없어 미확인이다. 화면이 다르면 멈추고 보이는 화면을 알려 준다.)
3. 확인: PC 터미널에서 아래를 돌리면 앞쪽 120번 안팎은 `200`, 그 뒤는 `429`가 나온다. 1분 뒤에는 다시 `200`이다. (`<운영 주소>`는 Vercel의 Production 주소. `/api/today`는 v3에서도 로그인 없이 부르는 주소다.)

   ```bash
   for i in $(seq 1 130); do curl -s -o /dev/null -w "%{http_code}\n" https://<운영 주소>/api/today; done | sort | uniq -c
   ```

   - 카운터는 Vercel 리전마다 따로 센다 (Vercel 문서). 한국에서 부르면 한 리전이라 위 숫자대로 나온다.
   - 이 확인은 120회 남짓의 함수 호출을 쓴다. 한 번만 한다.

#### 7-3. 만든 뒤 알아 둘 것

- 앱은 이 429를 "예상 못 한 오류"로 다룬다 (본문이 앱용 API의 JSON이 아니다). 1분 뒤 다시 시도하면 된다.
- `/api/cron/wake-db` 예약 작업(6번)은 제외 조건 덕분에 이 규칙에 걸리지 않는다. 6-2의 로그 확인에서 `200`이 계속 나오는지 한 번 본다.
- 출처 (2026-11-29 확인): Vercel "WAF Rate Limiting" (2026-08-28) https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting , "WAF Custom Rules" (2026-09-10, 예약 작업 경로 제외) https://vercel.com/docs/vercel-firewall/vercel-waf/custom-rules , "Rule Configuration Reference" (조건 이름 Starts with / Does not start with) https://vercel.com/docs/vercel-firewall/vercel-waf/rule-configuration

### 8. AI 켜기와 동의 (v3 B3-13, 예전 "AI 잠금 코드" 대신)

v2의 AI 잠금 코드(`AI_LOCK_CODE`)와 잠금 풀기 주소는 B3-13에서 지웠다. 이제 AI는 사람마다 켠다.
- 심바가 앱의 승인 화면에서 사용자마다 AI를 켜고 끈다. 새로 승인된 사람은 꺼짐이다.
- AI가 켜진 사람도 앱에서 AI 첫 사용 동의를 해야 쓴다. 동의는 설정에서 거둘 수 있다.
- **Vercel에 `AI_LOCK_CODE`가 남아 있으면 지워도 된다** (더 읽지 않는다). 이 브랜치가 운영에 나간 뒤에 지운다.

### 8-0. 개발용 시험 계정 (B3-45부터)

- 개발 DB에만 있는 오래 쓰는 시험 계정의 로그인 정보는 저장소 밖 `~/jipbap-dev/test-account.json`(폴더 0700, 파일 0600)에 있다. 실제 AI 확인(B3-45, QA3-03 등)에서 개발 서버로 쓴다. 값은 여기에 적지 않는다. 시작 상태로 되돌리는 방법과 개발 서버를 띄우는 방법은 `docs/api-v3.md` 8.16.

### 8-1. 계정 삭제 (v3 B3-15)

- 사용자는 앱의 설정에서 스스로 계정을 지운다. 비밀번호가 있는 계정은 비밀번호를, Apple·Google로만 들어온 계정은 10분 안의 다시 로그인을 요구한다.
- **심바 계정도 지울 수 있다(막지 않음).** 지우면 승인 화면을 볼 계정이 없다. 새 신청을 승인하려면 be가 운영 DB에서 새 계정의 `role`을 `admin`으로 바꿔야 한다(마이그레이션 B가 처음 한 일과 같다).
- Apple 토큰 취소에는 서버 키가 필요하다: `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`(Apple Developer > Keys의 Sign in with Apple 키 .p8 내용). 없으면 취소를 건너뛰고 서버 기록에 남긴다(`docs/ops-setup-social-login.md` 4장). 지금은 앱이 ID 토큰만 보내 취소할 토큰 자체가 없다(B3-15 보고).

### 9. AI 서비스 키 (v2 B2-17)

앱의 AI(일요일 초안의 싫은 재료 판정, 대화 입력, 레시피 초안)는 Anthropic의 Claude API(모델 Claude Sonnet 5.5, 2026-12-01 Opus 5.5에서 바꿈)를 쓴다. 비밀 키 `ANTHROPIC_API_KEY` 하나가 필요하다. 키가 없으면 AI 없이 동작한다 (일요일 초안은 판정 없이 만들어진다).

#### 9-1. 키 만들기와 결제 (한 번만) — 완료(2026-11-29)

1. <https://platform.claude.com>(Anthropic Console)에 평소 읽는 메일 주소로 가입한다. 2단계 인증을 켜 두기를 권한다.
2. Console의 결제(Billing) 화면에서 결제 수단을 등록하고 크레딧을 충전한다. 예상 비용은 월 $12~15다 (`docs/api-v2.md` 13.2). 월 상한은 두지 않기로 했다 (v2 Q18).
3. Console의 API Keys 화면에서 키를 **두 개** 만든다. 이름은 "집밥 운영용"과 "집밥 개발용"처럼 구분한다. 키는 만들 때 한 번만 보이므로 바로 비밀번호 관리자에 둔다. 채팅·파일·커밋에 붙여 넣지 않는다.

#### 9-2. 운영용 키를 Vercel에 넣기 — 완료(2026-11-29, 다음 배포부터 적용)

1. Vercel 프로젝트 > **Settings** > **Environment Variables**에서 새 변수를 추가한다.
   - Key: `ANTHROPIC_API_KEY`
   - Value: "집밥 운영용" 키. 앞뒤 공백이나 줄바꿈이 들어가지 않게 한다.
   - Environments: **Production만** (Preview, Development 끔). Preview 배포는 AI를 부르지 않는다.
   - Type: **Secret**
2. 저장하고 다시 배포한다 (6-1의 3번과 같다).

#### 9-3. 개발용 키를 이 PC에 넣기 (AI를 손으로 시험할 때만) — 완료(2026-11-29)

`.env.local`에 `ANTHROPIC_API_KEY=<"집밥 개발용" 키>` 한 줄을 더한다. `.env.local`은 커밋되지 않는다. 테스트(`pnpm check`, 앱·확장 E2E)는 이 키를 쓰지 않는다 (AI 호출은 가짜로 바꿔 시험한다). `next start`는 `.env.local`을 스스로 읽기 때문에, E2E 서버는 `db/e2e/server-env.ts`가 `ANTHROPIC_API_KEY`를 빈 값으로 넘겨 막는다(넘긴 환경 변수가 `.env.local`보다 이긴다). 그래도 키가 들어가면 서버가 E2E 서버(`E2E_TODAY` 또는 E2E용 로컬 DB)임을 알아보고 키 없음으로 다룬다(`data/ai/claude.ts`의 `hasAiKey`). E2E 서버를 손으로 띄울 때도 `readE2eServerEnv` 값을 넘긴다.

#### 9-4. 비용 보기와 키를 바꿀 때

- 비용과 사용량: Console의 Usage·Cost 화면 (날짜·모델별). 서버 로그(Vercel Logs)에는 호출마다 `[AI] 일요일 싫은 재료 판정: 입력 … / 출력 … 토큰`처럼 토큰 수만 남는다.
- 키가 새었다고 생각되면 Console에서 그 키를 지우고(Disable/Delete) 새 키를 만들어 9-2를 다시 한다.
- 키를 넣은 뒤 첫 일요일 15~16시(한국)에 Vercel > Schedules > Cron Jobs > `/api/cron/sunday-draft`의 View Logs에서 `[AI] 일요일 싫은 재료 판정`과 `[일요일 초안] … 만듦` 줄이 보이면 실제 호출이 된 것이다. be가 로컬 개발용 키로 판정을 한 번 불러 동작을 확인했다 (2026-11-29, 약 2초, 약 $0.007). 운영 쪽 확인은 다음 배포 뒤 첫 일요일이다.

#### 9-5. 사용자별 AI 사용량 (v3 B3-14)

- 사용자마다 AI 호출 하나에 한 줄을 DB(`ai_usage` 표)에 남긴다: 언제, 어느 길(대화 입력·레시피 초안·일요일 판정), 토큰 수, 대략 금액. 보낸 문장과 받은 내용은 남기지 않는다.
- 대략 금액은 토큰 수 × Claude Sonnet 5.5 가격표(입력 $2, 출력 $10, 캐시 쓰기 $2.5, 캐시 읽기 $0.1 / 100만 토큰, `domain/ai-usage.ts`)다. 실제 청구는 9-4의 Console에서 본다.
- 승인 화면의 사용자 목록에 사람마다 **이번 달**(한국 시각 매달 1일 00:00부터) 호출 수와 대략 금액이 보인다. 사용 한도는 없다.
- 앱 안의 비용 경보는 두지 않는다. 전체 비용 알림은 Anthropic Console의 비용 알림으로 받는다 (2026-12-01 심바 결정).
- 계정이 지워지면 그 사람의 기록도 함께 지워진다(승인 화면의 이번 달 사용량에서도 빠진다).
- **대화 캐시가 걸리는지 (v3 B3-38, R-1 감시)**: 되묻기 대화의 2턴째부터 호출은 `kind = 'assistant_turn'`으로 남는다. 매일 정리(`/api/cron/wake-db`)의 로그에 `[AI 캐시] 어제 대화 호출 n개 중 캐시 안 걸림 m개(x%)` 한 줄이 남는다(같은 로그에 `[대화 턴 정리] 오래된 대기 턴 n개 지움`도). 같은 값을 Supabase SQL Editor에서 보려면:
  ```sql
  select count(*) as calls, count(*) filter (where cache_read_tokens = 0) as misses
  from ai_usage
  where kind = 'assistant_turn'
    and called_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') - interval '1 day') at time zone 'Asia/Seoul'
    and called_at <  date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  ```
  (어제 한국 날짜 하루. 비율이 계속 높으면 지시문·도구·문맥 앞부분이 요청마다 바뀌는지 be에게 알린다.)

## 편집기에서 알아 둘 것

이 프로젝트는 TypeScript 7을 쓴다. TypeScript 7의 언어 서버는 Next.js의 편집기용 플러그인을 읽지 않는다. 그래서 그 플러그인이 편집기에서 알려 주던 실수는 편집기에 표시되지 않는다 (`docs/stack.md` T6, 심바 결정).

| 실수 | 편집기 | 개발 서버에서 그 화면을 열 때 | `pnpm build` |
|---|---|---|---|
| 서버 컴포넌트에서 `useState` 같은 클라이언트 전용 API를 씀 | 표시 없음 | 오류 (500) | 실패 |
| 라우트 설정 값이 틀림 (예: `dynamic`에 없는 값) | 표시 없음 | 오류 (500) | 실패 |
| page 파일에서 허용되지 않는 이름을 내보냄 | 표시 없음 | **잡히지 않음** | **잡히지 않음** |

- 일반 타입 오류와 Biome 진단은 편집기에 그대로 나온다.
- 개발 서버에서 화면 하나가 컴파일 오류면 고칠 때까지 다른 화면도 전부 500으로 열린다. 갑자기 모든 화면이 안 열리면 터미널의 첫 오류부터 본다.
- page 파일에는 컴포넌트와 Next.js가 정한 이름(`metadata`, `generateMetadata` 등)만 내보낸다. 이 규칙은 도구가 지켜 주지 않는다.

## 검색 엔진 제외

검색 결과에 이 앱이 나오지 않게 한다 (`docs/stack.md` T8). 운영 주소 자체는 숨기지 않는다.

- 모든 응답에 `X-Robots-Tag: noindex, nofollow` 헤더가 붙는다 (`next.config.ts`).
- 화면에는 `<meta name="robots" content="noindex, nofollow">`도 들어간다 (`app/layout.tsx`).
- `/robots.txt`는 수집을 막지 않는다 (`app/robots.ts`). 수집을 막으면 검색 엔진이 noindex 표시를 읽지 못해서다.

확인하는 법:

```bash
curl -sI http://localhost:3000/ | grep -i x-robots-tag
curl -s http://localhost:3000/robots.txt
```

## 폴더

```
app/      운영 주소의 안내 한 장(app/page.tsx, design-v2 23장)과 404. v1 웹 화면과 서버 액션은 v2에서 걷어냈다(F2-30). app/api/(예약 작업 주소와 앱용 JSON API, docs/api-v2.md)는 be가 쓴다
db/       DB 연결, 스키마, 마이그레이션, 시드. be가 쓴다. 설명은 db/README.md
domain/   순수 함수와 타입. be가 쓴다 (값 종류, 식단 생성, 하루 판정, 교체 후보, 오늘과 보여줄 주, 화면용 주간 식단, 설정 입력 검증. 설명은 docs/archive/api.md)
data/     서버 전용 데이터 접근 함수. be가 쓴다 (설정, 오늘, 주간 식단 불러오기·새로 짜기·확정, 끼니 변경. 설명은 docs/archive/api.md)
docs/     기획, 디자인, 스택, 결정 기록
e2e/      앱 Maestro가 쓰는 시작 상태 준비(app-prepare/)와 가짜 AI 대본(ai-scripts/). v1 웹 Playwright 테스트는 걷어냈다(F2-30)
```

- `app/`에서는 `db/`와 DB 패키지를 직접 import하지 않는다. `data/`의 함수를 부른다. 린트가 막는다.
- `AGENTS.md`는 Next.js가 관리하는 파일이다. 지우지 않는다. Next.js 코드를 쓸 때는 설치된 버전의 문서(`node_modules/next/dist/docs/`)를 본다.

## 설치된 버전 (B-01 ~ B-14, B-20, B-21, F-01, 2026-11-28)

정확한 값은 `package.json`과 `pnpm-lock.yaml`이 기준이다. 버전은 범위(`^`) 없이 고정한다.

| 패키지 | 버전 |
|---|---|
| next | 16.4.6 |
| react, react-dom | 19.3.1 |
| typescript | 7.0.2 |
| @biomejs/biome | 2.6.9 |
| tailwindcss, @tailwindcss/turbopack | 4.3.5 |
| babel-plugin-react-compiler | 1.0.0 |
| vitest | 5.1.2 |
| pg | 8.23.1 |
| drizzle-orm | 0.45.4 |
| drizzle-kit | 0.31.11 |
| @electric-sql/pglite | 0.6.0 |
| zod | 4.6.7 |

- `@electric-sql/pglite`는 0.6.1이 하루 전(2026-11-27)에 나왔지만 0.6.0(2026-11-23)을 넣었다. pnpm은 갓 나온 버전을 바로 받지 않게 하는 보호 장치(공급망 보호)가 있는데, 0.6.1을 버전까지 지정해 설치하자 pnpm이 `pnpm-workspace.yaml`에 그 버전을 예외(`minimumReleaseAgeExclude`)로 적어 넣었다. 예외를 남기지 않으려고 되돌리고 0.6.0을 골랐다.
- v1 웹 화면만 쓰던 `lucide-react`(아이콘), `@base-ui/react`(시트·확인 창)와 웹 E2E의 `@playwright/test`·`@axe-core/playwright`는 웹 화면을 걷어내며 루트에서 뺐다 (F2-30). `extension/`(웹뷰 주입 순수 모듈)은 자기 `@playwright/test`를 가진다 (`extension/package.json`).
- `drizzle-kit`이 끌고 오는 `esbuild`의 설치 스크립트는 실행하지 않는다 (`pnpm-workspace.yaml`의 `allowBuilds`). 실행하지 않아도 `pnpm db:generate`가 돈다.
