# 집밥 플래너

일주일 식단을 한 번에 정하고 장보기 목록을 만드는 1인용 웹 앱이다.

- 무엇을 만드는지: [`SPEC.md`](SPEC.md)
- 어떻게 일하는지: [`TEAM.md`](TEAM.md)
- 기술 스택과 그 이유: [`docs/stack.md`](docs/stack.md) (컨펌 기록은 11장)
- 티켓과 인수 조건: [`docs/tickets.md`](docs/tickets.md)
- be가 fe에게 주는 타입과 함수: [`docs/api.md`](docs/api.md)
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
| `pnpm e2e` | 화면 테스트 (Playwright E2E). 운영 빌드를 3100번 포트에 띄워 폭 360과 430 두 가지로 돌린다. `pnpm check`에는 들어 있지 않다. 처음 한 번은 아래 "화면 테스트 (E2E)"의 브라우저 내려받기가 필요하다 |
| `pnpm db:check` | DB 연결 확인 (서버 인증서 검증 포함) |
| `pnpm db:migrate` | 아직 적용하지 않은 DB 구조 변경(`db/migrations/`)을 적용한다 |
| `pnpm db:seed` | 재료와 레시피 시드를 넣는다. 이미 있는 것은 건드리지 않는다 |
| `pnpm db:verify` | 실제 DB에서 RLS, 읽기·쓰기, 묶음 트랜잭션을 확인한다. 데이터를 바꾸지 않는다 |
| `pnpm db:generate` | `db/schema.ts`를 고친 뒤, 달라진 만큼의 SQL 파일을 만든다 (be가 쓴다) |

## 화면 테스트 (E2E)

실제 브라우저(Chromium)를 띄워 화면을 눌러 보는 테스트다 (`docs/stack.md` F4). 테스트 파일은 `e2e/*.e2e.ts`, 설정은 `playwright.config.ts`다.

```bash
# 처음 한 번: 테스트용 브라우저를 내려받는다 (약 210MB, ~/Library/Caches/ms-playwright/ 에 들어간다)
pnpm exec playwright install --only-shell chromium

# 돌리기. 빌드와 서버 띄우기는 Playwright가 한다.
pnpm e2e
```

- 3100번 포트를 쓴다. 그 포트에 다른 서버가 떠 있으면 시작하지 않는다. 개발 서버(3000)는 켜 둔 채로 돌려도 된다.
- F-01의 테스트는 DB를 쓰지 않는다. DB를 쓰는 테스트(F-02부터)의 준비물은 B-21에서 이 문서에 더한다.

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

운영용 프로젝트는 배포(B-19) 때 하나 더 만든다. 그때 이 문서에 순서를 더한다.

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
app/      화면(라우트)과 서버 액션. fe가 쓴다
db/       DB 연결, 스키마, 마이그레이션, 시드. be가 쓴다. 설명은 db/README.md
domain/   순수 함수와 타입. be가 쓴다 (값 종류, 식단 생성, 하루 판정, 교체 후보, 설정 입력 검증. 설명은 docs/api.md)
data/     서버 전용 데이터 접근 함수. be가 쓴다 (지금은 설정 읽기·저장. 설명은 docs/api.md)
docs/     기획, 디자인, 스택, 결정 기록
e2e/      화면 테스트 (Playwright). fe가 쓴다
```

- `app/`에서는 `db/`와 DB 패키지를 직접 import하지 않는다. `data/`의 함수를 부른다. 린트가 막는다.
- `AGENTS.md`는 Next.js가 관리하는 파일이다. 지우지 않는다. Next.js 코드를 쓸 때는 설치된 버전의 문서(`node_modules/next/dist/docs/`)를 본다.

## 설치된 버전 (B-01 ~ B-12, F-01, 2026-11-28)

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
| lucide-react | 1.82.0 |
| @playwright/test | 1.65.1 |
| @axe-core/playwright | 4.14.1 |

- `@electric-sql/pglite`는 0.6.1이 하루 전(2026-11-27)에 나왔지만 0.6.0(2026-11-23)을 넣었다. pnpm은 갓 나온 버전을 바로 받지 않게 하는 보호 장치(공급망 보호)가 있는데, 0.6.1을 버전까지 지정해 설치하자 pnpm이 `pnpm-workspace.yaml`에 그 버전을 예외(`minimumReleaseAgeExclude`)로 적어 넣었다. 예외를 남기지 않으려고 되돌리고 0.6.0을 골랐다.
- `lucide-react`(아이콘)는 날마다 새 버전이 나온다. 설치한 날의 최신(1.83.0)은 나온 지 몇 시간밖에 안 돼서 하루 전 버전인 1.82.0을 넣었다 (`docs/stack.md` 10.9에서 조사한 버전이다). pnpm이 `pnpm-workspace.yaml`에 예외를 적어 넣지 않았다.
- `drizzle-kit`이 끌고 오는 `esbuild`의 설치 스크립트는 실행하지 않는다 (`pnpm-workspace.yaml`의 `allowBuilds`). 실행하지 않아도 `pnpm db:generate`가 돈다.
