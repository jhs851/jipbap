# db/

DB 연결, 스키마, 마이그레이션, 시드. be가 쓴다. `app/`에서는 이 폴더를 import하지 않는다 (`data/`의 함수를 부른다).

화면이 쓰는 타입과 값의 규칙은 [`docs/archive/api.md`](../docs/archive/api.md)에 있다. 이 문서는 DB를 고치는 사람이 읽는다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `schema.ts` | 테이블 7개의 정의. **DB 구조를 바꿀 때 고치는 곳은 여기 하나다** |
| `migrations/` | `schema.ts`에서 만들어 낸 SQL 파일과 그 기록. 이미 적용한 파일은 손으로 고치지 않는다. 데이터를 고치는 파일은 직접 쓴다 (아래 "데이터 마이그레이션") |
| `migrate.ts`, `migration-count.ts` | 아직 적용하지 않은 SQL 파일을 DB에 적용한다 (`pnpm db:migrate`). 적용한 수 세기는 운영용 준비와 함께 쓴다 |
| `seed/ingredients.ts`, `seed/recipes.ts` | 시드 값. SPEC 4장 그대로 |
| `seed/settings.ts` | 설정 기본값 (1,800 kcal / 165 g, 일요일 점심 치팅). 기준 숫자를 적어 두는 곳은 여기뿐이다 |
| `seed/seed-database.ts`, `seed.ts` | 시드를 DB에 넣는 함수와 그 실행 스크립트 (`pnpm db:seed`) |
| `client.ts` | Drizzle 연결. 앱은 `getDb()`, 스크립트는 `connect()` |
| `pg-pool.ts`, `connection-target.ts`, `tls.ts` | 환경 변수의 주소로 연결 풀 만들기, 주소 읽기, 인증서 검증 설정. `tls.ts`는 인증서 경로를 글자 그대로 적는다 (빌드가 그 파일만 서버 함수에 싣게. 변수로 바꾸면 저장소 전체가 실린다) |
| `production/` | 운영용 DB 준비 (`pnpm db:prod:setup`). 아래 "명령" 표 밑 |
| `certs/supabase-ca.crt` | Supabase의 루트 인증서. 비밀 값이 아니다 |
| `check-connection.ts` | 연결 확인 (`pnpm db:check`) |
| `verify.ts` | 실제 DB에서만 볼 수 있는 것 확인 (`pnpm db:verify`) |
| `testing/` | 테스트용 메모리 DB(PGlite)와 테스트 도우미. `insert-week-plan.ts`는 메뉴 이름으로 적은 한 주를 넣는다 (data/ 테스트와 E2E 준비 함수가 함께 쓴다) |
| `e2e/` | E2E 테스트용 로컬 DB: 서버(`local-server.ts`, `serve.ts`), 주소(`local-target.ts`), 초기화(`reset.ts`, `reset-database.ts`), 표시(`marker.ts`), 앱 Maestro 준비(`e2e/app-prepare/`)와 쿠팡 확장 Playwright가 부르는 준비 함수(`prepare.ts`, `server-env.ts`). 아래 "E2E 테스트용 로컬 DB" |

## 명령

| 명령 | 하는 일 | 어느 주소로 |
|---|---|---|
| `pnpm db:check` | 주소 두 개로 접속해 본다. 서버 인증서를 검증한다 | 둘 다 |
| `pnpm db:generate` | `schema.ts`가 달라진 만큼의 SQL 파일을 `migrations/`에 만든다. DB에 접속하지 않는다 | 없음 |
| `pnpm db:migrate` | 아직 적용하지 않은 SQL 파일을 순서대로 적용한다 | `DATABASE_URL_SESSION` |
| `pnpm db:seed` | 재료 23개, 레시피 19개, 설정 기본값을 넣는다. 이미 있는 것은 건드리지 않는다 | `DATABASE_URL_SESSION` |
| `pnpm db:verify` | RLS 상태, 읽기·쓰기, 묶음 트랜잭션을 확인한다. 데이터를 바꾸지 않는다 | 둘 다 |
| `pnpm db:prod:setup` | **운영용** DB에 마이그레이션과 시드를 넣는다 | 실행할 때 붙여 넣는 운영용 Session pooler 주소 (`.env.local`을 쓰지 않는다) |
| `pnpm e2e:db` | E2E 테스트용 로컬 DB(PGlite)를 `127.0.0.1:54329`에 띄운다. 빈 DB에 표시, 마이그레이션, 시드를 넣고 접속을 받는다 | 없음 (Supabase에 접속하지 않는다) |
| `pnpm e2e:db:reset` | 띄워 둔 로컬 DB의 모든 테이블을 비우고 시드를 다시 넣는다 | 코드에 고정된 로컬 주소 |

`db:`로 시작하는 명령은 `.env.local`을 읽는다 (`db:prod:setup`은 예외: 환경 변수로 불러오지 않고, 개발용 프로젝트와 비교하는 데만 읽는다). `e2e:`로 시작하는 명령은 읽지 않는다. 여러 번 실행해도 된다.

새 개발용 DB를 준비하는 순서 (`.env.local`의 주소로 접속한다):

```bash
pnpm db:check     # 접속되는지
pnpm db:migrate   # 테이블 만들기
pnpm db:seed      # 재료와 레시피 넣기
pnpm db:verify    # RLS와 트랜잭션 확인
```

**운영용 DB에는 위 명령을 쓰지 않는다.** 운영용 주소를 `.env.local`에 넣으면 개발용과 헷갈려 잘못된 DB에 쓰기 쉽다. 운영용은 `pnpm db:prod:setup` 하나로 마이그레이션과 시드를 넣는다 (`production/setup.ts`, README의 "5. 배포 (B-19)").

- 주소는 실행할 때 화면에 보이지 않게 붙여 넣는다. 파일, 환경 변수, 셸 기록에 남지 않는다. `.env.local`은 불러오지 않는다.
- 붙여 넣은 주소가 `.env.local`의 개발용 프로젝트와 같으면 멈춘다. Supabase 세션 모드 풀러 주소만 받는다. 대상 프로젝트 ref를 보여 주고 `prod`를 쳐야 진행한다. 사람이 치는 터미널(TTY)에서만 돈다.
- 판단 함수는 `production/target.ts`(순수 함수, 테스트 `production/target.test.ts`), 입력은 `production/terminal-input.ts`.
- DB 구조가 바뀌면: 개발용에 `pnpm db:migrate`로 먼저 적용해 확인한 뒤, 운영용에 `pnpm db:prod:setup`을 돌린다. 이미 적용한 마이그레이션과 이미 있는 시드는 건너뛴다.
- 운영용에서 `db:verify`(RLS·트랜잭션 확인)는 돌리지 않는다. 같은 마이그레이션이 개발용에서 확인됐다.

## DB 구조를 바꾸는 법 (마이그레이션)

마이그레이션은 DB 구조의 변경을 순서 있는 SQL 파일로 남기는 것이다. 코드의 git 이력과 같은 역할을 DB 구조에 대해 한다.

1. `schema.ts`를 고친다.
2. `pnpm db:generate --name=무엇을_바꿨는지`를 실행한다. `migrations/`에 `0001_무엇을_바꿨는지.sql`이 생긴다.
3. 생긴 SQL 파일을 읽어 본다. 컬럼을 지우거나 이름을 바꾸는 문장이 있으면 데이터가 사라지지 않는지 확인한다.
4. `pnpm test`를 돌린다. 테스트는 `migrations/`의 파일을 처음부터 전부 메모리 DB에 적용하고 검사한다.
5. `pnpm db:migrate`로 개발용 DB에 적용한다.
6. `schema.ts`, SQL 파일, `migrations/meta/`를 함께 커밋한다.

알아 둘 것:

- **이미 적용한 SQL 파일은 고치지 않는다.** 고칠 것이 있으면 `schema.ts`를 다시 고쳐 새 파일을 만든다. 어느 파일까지 적용했는지는 DB 안의 `drizzle.__drizzle_migrations` 표에 기록되고, 이미 적용한 파일은 다시 실행되지 않는다.
- 대시보드의 SQL 편집기로 테이블을 직접 고치지 않는다. 고치면 `schema.ts`와 DB가 어긋난다.
- SQL 파일은 `drizzle-kit generate`가 만들고, 적용은 `db/migrate.ts`가 Drizzle의 `migrate()` 함수로 한다. `drizzle-kit migrate` 명령을 쓰지 않는 이유는 접속 설정(인증서 검증, 오류 문구)을 다른 스크립트와 한 곳에서 같이 쓰기 위해서다. 테스트의 메모리 DB도 같은 `migrate()` 함수로 같은 파일을 적용한다.
- `migrations/`는 Biome의 검사 대상에서 뺐다 (도구가 만든 파일이다).

### 구조가 아니라 데이터를 고칠 때 (데이터 마이그레이션)

이미 DB에 들어 있는 줄의 값을 모든 DB(개발용, 운영용)에서 똑같이 고쳐야 할 때도 마이그레이션 파일을 쓴다. 시드는 "없는 것만 넣는다"라서 시드 파일을 고쳐도 이미 있는 줄은 바뀌지 않기 때문이다.

1. `pnpm db:generate --custom --name=무엇을_고쳤는지`를 실행한다. 빈 SQL 파일이 생긴다.
2. 그 파일에 `UPDATE` 문을 직접 쓴다. 문장 사이에는 `--> statement-breakpoint`를 둔다.
3. 시드 파일도 같은 값으로 고친다 (새 DB는 시드로 그 값을 받는다).
4. 나머지는 위의 4~6번과 같다.

지킬 것:

- **예전 값 그대로인 줄만 고친다.** `WHERE` 조건에 "지금 값이 예전 시드 값일 때"를 넣는다. 앱에서 이미 고친 값을 덮어쓰지 않기 위해서다.
- 빈 DB에서 실행돼도 문제가 없어야 한다. 마이그레이션은 시드보다 먼저 돌기 때문에 새 DB에서는 고칠 줄이 없다.
- 예: `0001_seed_coupang_queries.sql` (대구와 현미밥의 쿠팡 검색어). 테스트는 `db/seed-coupang-queries-migration.test.ts`.

## 테이블

SPEC 7장의 7개다. SPEC에 없는 컬럼은 `settings.id` 하나뿐이다 (설정을 한 줄로 고정하는 키).

| 테이블 | 한 줄이 뜻하는 것 | 키와 제약 |
|---|---|---|
| `recipes` | 레시피 하나 | `meal`은 쓰일 끼니 lunch/dinner/lunch_dinner/snack (v3 B3-23, 점심·저녁 둘 다가 lunch_dinner). `main_protein`은 5개 분류 중 하나이고, 간식이면 비어 있고 점심·저녁이면 반드시 있다. `kcal` > 0, `protein_g` >= 0. 옛 `slot` 칸은 0030부터 쓰지 않는다 (`docs/api-v3.md` 5.6) |
| `ingredients` | 재료 하나 | `name`은 고유. `category`는 3개 중 하나. `unit`은 g/개/모/봉/스쿱/쪽 중 하나이거나 비어 있다 |
| `recipe_ingredients` | 레시피에 든 재료 한 줄 | (`recipe_id`, `ingredient_id`)가 키. `amount`는 비어 있거나 0보다 크다 |
| `weekly_plans` | 한 주의 식단 | `week_start`는 고유하고 월요일이어야 한다. `status`는 draft/confirmed |
| `plan_items` | 식단의 칸 하나 (어느 날 어느 끼니) | (`plan_id`, `date`, `slot`)이 고유. `kind`가 recipe면 `recipe_id`가 있어야 하고, cheat/eat_out/skip이면 비어 있어야 한다 |
| `shopping_checks` | 그 식단에서 그 재료의 "집에 있음" 체크 | (`plan_id`, `ingredient_id`)가 키 |
| `settings` | 설정. 한 줄뿐이다 | `id`는 1만 된다. `cheat_slot`은 lunch/dinner |

be가 정한 표현 세 가지 (SPEC 7장이 초안이라 정해 두지 않은 부분):

- **`ingredients.unit`이 비어 있으면(null) "분량을 정하지 않는 품목"이다.** 김치, 다진마늘, 고추장, 올리브유, 소금·후추가 그렇다. 이 품목이 레시피에 연결될 때는 `recipe_ingredients.amount`도 비어 있다. SPEC이 분량을 주지 않은 품목에 단위나 분량을 지어내지 않으려는 것이다. 단위가 없는 재료는 상시 재고(`is_staple`)여야 한다 (DB 제약). 설정 화면의 "해제 불가"와 레시피 폼의 "분량 없음"이 이 값으로 갈린다.
- **`ingredients.pack_size`는 숫자 목록이다** (Postgres의 `integer[]`). 살 수 있는 묶음 크기를 재료 단위로 적는다. 계란 `{10,15}`, 두부 `{1}`, 현미밥 `{1}`. 비어 있으면 필요량 그대로 산다. 계란 판이 두 가지라 숫자 하나로는 담을 수 없었다. 올림 계산은 B-16이다.
- **`settings.cheat_weekday`는 mon~sun 글자다.** 숫자로 두면 0이 일요일인지 월요일인지 헷갈린다.

DB 제약이 지키지 못하는 것 (테이블 둘을 함께 봐야 하는 규칙). `data/` 함수가 지킨다:

- 단위가 있는 재료를 레시피에 연결할 때는 분량이 있어야 하고, 단위가 없는 재료는 분량이 없어야 한다.
- `plan_items.date`가 그 식단의 주(월~일) 안에 있어야 한다.
- 칸의 끼니에 그 레시피를 쓸 수 있어야 한다 (점심 칸에는 점심만·둘 다, 저녁 칸에는 저녁만·둘 다, `servesSlot`). 치팅은 점심·저녁에만 둔다.
- 한 식단의 칸은 항상 21개다 (7일 × 3끼).

`data/`가 지키는 방법 (B-13, B-14): 식단을 쓰는 길은 `data/week-store.ts`의 `replaceWeekItems`(21칸 통째로)와 `setMealRecipe`·`setMealOut`(이미 있는 칸 하나 고치기)뿐이다. 통째로 쓸 때는 날짜가 그 주 안인지와 21칸인지를 검사하고, 칸 하나를 고칠 때는 `domain/`의 후보 계산을 거친 레시피만 넣는다. 식단을 바꾸는 트랜잭션은 첫 줄에서 잠금(`lockPlanWrites`)을 잡아 한 번에 하나씩 돈다.

지우기:

- 식단(`weekly_plans`)을 지우면 그 식단의 칸과 체크도 함께 지워진다 (`on delete cascade`).
- 식단에 쓰인 레시피, 레시피에 쓰인 재료는 지울 수 없다 (`on delete restrict`). 레시피는 지우지 않고 비활성화한다 (B-18).

## 시드

- 재료 23개, 레시피 19개, 재료 연결 87줄. 값은 SPEC 4장 그대로이고, `db/seed/spec-match.test.ts`가 `SPEC.md`를 직접 읽어 시드와 비교한다. SPEC 4장의 표를 고치면 이 테스트가 실패하므로 시드도 함께 고친다.
- "없는 것만 넣는다"가 규칙이다. 재료는 같은 이름이, 레시피는 같은 끼니의 같은 이름이 이미 있으면 건드리지 않는다. 그래서 앱에서 고친 값(쿠팡 검색어, 칼로리)이 시드를 다시 돌려도 되돌아가지 않는다.
- 반대로, 시드 파일의 값을 고쳐도 이미 들어 있는 줄은 바뀌지 않는다. 앱에서 레시피 이름을 바꾼 뒤 시드를 다시 돌리면 원래 이름의 레시피가 새로 생긴다. 시드는 빈 DB를 채우는 용도다.
- 설정 기본값도 시드가 넣는다 (`seed/settings.ts`, B-05). 설정 줄이 이미 있으면 건드리지 않는다. 앱에서 저장한 설정이 시드를 다시 돌려도 기본값으로 되돌아가지 않는다.
- 쿠팡 검색어는 재료 이름과 같다. 셋만 다르다: 목살 "돼지 목살 구이용", 대구(또는 광어) "대구", 현미밥 "즉석 현미밥".

## RLS (행 단위 보안)

RLS는 "이 계정은 이 표의 어느 줄을 볼 수 있나"를 Postgres가 직접 막는 기능이다. 켜 두고 허용 규칙(정책)을 하나도 만들지 않으면 아무 줄도 보이지 않고 쓸 수도 없다.

- 7개 테이블 모두 켜져 있고 정책은 없다. `schema.ts`의 `.enableRLS()`가 마이그레이션에 `ENABLE ROW LEVEL SECURITY`를 넣는다. **새 테이블을 만들 때도 `.enableRLS()`를 붙인다.**
- 왜 켜나: Supabase는 테이블마다 REST 주소를 만들어 주는 기능(Data API)이 있다. 이 앱은 쓰지 않아서 대시보드에서 꺼 둔다. 누가 다시 켜도 테이블이 열리지 않게 하는 두 번째 잠금이 RLS다 (`docs/stack.md` 4.6).
- 서버는 영향을 받지 않는다. 서버가 접속하는 `postgres` 계정은 테이블의 소유자이고, 소유자는 RLS를 건너뛴다. 개발용 프로젝트에서 확인한 값: `postgres`는 superuser가 아니고, RLS 건너뛰기 권한(`BYPASSRLS`)이 있고, 7개 테이블을 소유한다.
- 개발용 프로젝트에서 본 것 (2026-11-28): Data API가 쓰는 `anon` 계정에는 새 테이블의 읽기·쓰기 권한이 자동으로 주어져 있었다. 그래도 RLS 때문에 `anon`으로 읽으면 0줄이다. 즉 Data API가 켜져 있다면 테이블을 막고 있는 것은 RLS뿐이다.
- 확인하는 법: `pnpm db:verify`. 메모리 DB에서는 `db/rls.test.ts`가 소유자 계정과 소유자가 아닌 계정을 만들어 같은 것을 검사한다.
- `drizzle.__drizzle_migrations` 표(마이그레이션 기록)에는 RLS가 없다. `public` 스키마 밖이라 Data API의 대상이 아니다.

## E2E 테스트용 로컬 DB (B-21)

E2E 테스트는 DB를 매번 통째로 비운다. 그래서 Supabase의 DB를 쓰지 않고 이 PC 안에서 도는 PGlite를 쓴다 (`docs/stack.md` T10, 심바 결정 2026-11-29). 쓰는 사람용 설명은 README의 "E2E 테스트 서버와 잠금", 준비 함수 쓰는 법은 `docs/archive/api.md` 15장(v1 이력, 함수는 그대로)과 `docs/api-v2.md` 8장(앱 Maestro 시작 상태)에 있다. 지금 이 DB를 쓰는 E2E는 앱 Maestro와 쿠팡 확장 Playwright다 (v1 웹 Playwright는 F2-30에서 걷어냈다).

- **서버** (`e2e/local-server.ts`): PGlite는 프로세스 안에서 도는 Postgres라 원래는 다른 프로세스가 붙을 수 없다. PGlite가 주는 `execProtocolRaw`(Postgres 통신 규약의 메시지를 그대로 받아 처리하는 함수)에 TCP 소켓으로 들어온 메시지를 넘기고 답을 돌려보내는 작은 서버를 두었다. 앱(`next start`)과 테스트의 준비 함수가 각자의 프로세스에서 같은 DB에 붙는다. 새 패키지는 없다 (`@electric-sql/pglite-socket`은 PGlite 0.6.1을 요구해서 쓰지 않았다).
- **연결 여러 개**: PGlite는 세션이 하나다. 한 소켓이 트랜잭션을 끝낼 때까지 다른 소켓의 메시지를 기다리게 해서 트랜잭션 단위로 번갈아 쓴다. 트랜잭션을 쥔 채 끊긴 소켓은 취소(rollback)하고 세션을 내놓는다. 테스트는 `e2e/local-server.test.ts`.
- **주소** (`e2e/local-target.ts`): `127.0.0.1:54329`로 고정이다. 127.0.0.1에서만 듣기 때문에 다른 컴퓨터에서 접속할 수 없다. 인증이 없고(사용자 이름과 비밀번호를 보지 않는다) TLS도 없다. 테스트 데이터만 든 DB다.
- **TLS 예외** (`tls.ts`의 `readTlsOptionsFor`): 앱의 연결은 서버 인증서를 항상 검증한다. 접속 대상의 호스트가 글자 그대로 `127.0.0.1`이고 포트가 `54329`일 때만 TLS 없이 붙는다. `localhost` 같은 이름, 다른 포트, Supabase 주소는 해당하지 않는다. 예외를 켜는 환경 변수는 없고, Vercel에서는 그 주소여도 걸리지 않는다. 테스트는 `e2e/local-target.test.ts`. 2026-11-29에 `pnpm db:check`로 개발용 연결이 여전히 인증서를 검증하는 것을 확인했다.
- **초기화가 다른 DB를 지우지 못하는 이유**: (1) 준비 함수와 초기화 명령은 `e2e/connect.ts`의 `connectE2e()`로만 접속하고, 그 대상은 위 주소 하나다. 환경 변수를 읽지 않는다. (2) 접속한 뒤 DB 안의 표시(`e2e.reset_marker`, `e2e/marker.ts`)를 확인한다. 표시는 서버가 뜰 때 "테이블이 하나도 없는 빈 DB"에만 만든다. 같은 포트에 다른 Postgres가 떠 있어도 표시가 없으니 비우지 않는다. 표시는 **마이그레이션 파일에 넣지 않는다** (넣으면 모든 DB에 생긴다). (3) Vercel에서는 실행을 거부한다.
- **바뀐 것 (2026-11-28 → 11-29)**: 처음에는 E2E 전용 Supabase 프로젝트를 전제로 "전용 환경 변수, 앱의 DB와 같은 주소면 거부, 빈 DB에만 표시를 만드는 준비 명령"을 두었다. DB가 PC 안으로 오면서 주소를 잘못 붙여 넣을 변수 자체가 없어져 앞의 두 가지와 준비 명령을 없앴다. 표시 확인과 Vercel 거부는 남겼다.
- 초기화(`e2e/reset-database.ts`)는 `db/schema.ts`에 정의된 테이블 전부를 `TRUNCATE ... RESTART IDENTITY CASCADE`로 비우고 시드를 넣는다. 비우기와 시드가 트랜잭션 하나다. 번호가 1부터 다시 시작해서 레시피 id가 매번 1~19다. 테이블을 새로 만들면 자동으로 대상에 들어간다.
- 새 마이그레이션 파일은 서버를 다시 띄울 때 적용된다 (띄울 때마다 처음부터 전부 적용한다).
- 한계: 운영 Postgres(17)와 같은 프로그램이 아니고 풀러를 거치지 않는다. 마이그레이션을 진짜 Supabase에서 먼저 돌려 보는 일은 개발용 프로젝트에서 한다.

## 연결과 인증서

- 주소는 환경 변수 두 개다. `DATABASE_URL`(트랜잭션 모드 풀러, 포트 6543)은 앱이, `DATABASE_URL_SESSION`(세션 모드 풀러, 포트 5432)은 마이그레이션과 시드가 쓴다.
- 주소의 물음표 뒤 옵션(`sslmode` 등)은 읽지 않는다. TLS 설정은 `tls.ts` 한 곳에서 정한다.
- 접속할 때 서버 인증서를 검증한다. `certs/supabase-ca.crt`를 믿을 인증 기관으로 넘긴다. 검증을 끄는 옵션은 없다. 파일이 없으면 무엇을 해야 하는지 알려 주고 접속하지 않는다.
- 지금 들어 있는 인증서: Supabase Root 2021 CA, 만료 2031-04-26. Supabase가 인증서를 바꾸면 접속이 인증서 오류로 실패한다. 그때는 대시보드에서 새 파일을 받아 같은 경로에 덮어쓴다.
- 앱의 연결 풀은 연결이 1개다. `db.transaction(async (tx) => ...)` 안에서는 반드시 `tx`로만 질의한다. 그 안에서 바깥의 `db`로 질의하면 하나뿐인 연결을 서로 기다리다 멈춘다.
- 트랜잭션 모드 풀러에서는 이름 붙은 prepared statement를 쓸 수 없어서 Drizzle의 `.prepare()`를 쓰지 않는다.

## 나중에 `user_id`를 붙일 때 바꿀 곳

v1은 사용자가 한 명이라 `user_id`가 없다. v3에서 로그인을 붙일 때 테이블마다 바꿀 곳이다. 컬럼을 더하는 순서는 어디나 같다: (1) `user_id`를 비워 둘 수 있는 컬럼으로 추가, (2) 있던 줄에 첫 사용자의 값을 채움, (3) `not null`로 바꿈.

진행 (v3): (1)은 마이그레이션 A의 `0018_owner_columns`(B3-06)로 했다. (2)는 B(B3-07), (3)과 아래 제약 변경은 C(B3-08)다. 순서와 이유는 [`docs/v3-auth-design.md`](../docs/v3-auth-design.md) 4장.

| 테이블 | `user_id`를 직접 두나 | 바꿀 제약 | 그 밖에 |
|---|---|---|---|
| `recipes` | 둔다 | 없음 (이름이 고유하지 않다) | 시드를 사용자마다 넣을지, 공용 레시피를 둘지 정해야 한다 (SPEC 9장 v3 "레시피 풀 공유"). 시드의 "이미 있나" 검사(끼니 + 이름)에 사용자를 더한다 |
| `ingredients` | 둔다 | `ingredients_name_unique`: (`name`) → (`user_id`, `name`) | 상시 재고 여부(`is_staple`)와 쿠팡 검색어가 사용자마다 달라진다. 시드의 `on conflict (name)`도 (`user_id`, `name`)으로 바꾼다 |
| `recipe_ingredients` | 두지 않는다 | 없음 | `recipes`를 거쳐 사용자가 정해진다. 레시피와 재료가 같은 사용자의 것인지는 `data/` 함수가 검사한다 |
| `weekly_plans` | 둔다 | `weekly_plans_week_start_unique`: (`week_start`) → `weekly_plans_user_week_start_unique` (`user_id`, `week_start`). C를 기다리지 않고 B3-09의 `0020_weekly_plans_per_user`로 했다 | B-02 3번의 "같은 주에 식단 하나"가 "사용자마다 같은 주에 하나"가 된다 |
| `plan_items` | 두지 않는다 | 없음 | `weekly_plans`를 거쳐 사용자가 정해진다 |
| `shopping_checks` | 두지 않는다 | 없음 | `weekly_plans`를 거쳐 사용자가 정해진다 |
| `settings` | 둔다 | `settings_single_row_check`(`id = 1`)를 지우고, 키를 `id`에서 `user_id`로 바꾼다 | "한 줄뿐"이 "사용자마다 한 줄"이 된다. 가입할 때 기본값 한 줄을 넣는다 |

테이블 밖에서 바뀌는 것:

- `data/`의 모든 함수가 "누구의 데이터인가" 조건을 받는다. DB에 닿는 길이 `data/` 하나뿐이라 고칠 곳이 거기로 모인다 (`docs/stack.md` 4.5).
- RLS에 정책을 만들지는 그때 정한다. 지금처럼 서버만 DB에 붙는다면 정책 없이 `data/`의 조건으로 충분하고, 브라우저가 Supabase에 직접 붙는 구조로 바꾼다면 사용자별 정책이 필요하다.
- id는 1부터 오르는 숫자다. 다른 사용자의 id를 짐작할 수 있으므로, `data/` 함수는 id만 믿지 말고 항상 사용자 조건과 함께 조회한다.
