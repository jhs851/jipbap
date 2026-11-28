# be가 fe에게 주는 것 (함수와 타입)

- 작성: be. 2026-11-28에 B-02(DB 스키마), B-03·B-04(시드)까지 반영했다.
- 이 문서는 티켓이 끝날 때마다 늘어난다. 지금 있는 것은 **값의 규칙, 값 종류(타입), 테이블별 타입, 시드가 넣는 데이터**다. 화면이 부를 함수는 아직 없다. 맨 아래 "아직 없는 것"에 어느 티켓에서 생기는지 적었다.
- DB를 고치는 사람이 읽을 내용(마이그레이션, RLS, `user_id`)은 [`db/README.md`](../db/README.md)에 있다.

## 1. 원칙

1. **사용자 동작 하나 = `data/` 함수 하나 = DB 트랜잭션 하나** (R7). 서버 액션 하나는 `data/` 함수 하나만 부르면 된다. 함수가 여러 줄을 바꾸더라도 전부 저장되거나 전부 저장되지 않는다. 성공 결과에는 화면이 알려야 할 변화가 들어 있다 (예: 교체로 간식이 함께 바뀌었는지).
2. **`data/`는 서버 전용, `domain/`은 어디서나.** `data/`의 함수는 서버 컴포넌트와 서버 액션에서만 부른다. `domain/`의 타입과 순수 함수는 클라이언트 컴포넌트에서도 import할 수 있다. `db/`는 `app/`에서 import하지 않는다 (린트가 막는다).
3. **화면에는 필요한 값만 고른 평범한 객체를 준다** (R1). DB의 줄을 그대로 넘기지 않는다. 그 객체의 타입은 `domain/`에 둔다.
4. **검증은 서버가 최종이다.** 저장 여부는 `data/` 함수가 정한다. 거절은 예외가 아니라 값으로 돌려주고, 사유는 문구가 아니라 코드다 (R4). 결과 타입은 첫 쓰기 함수(B-05)와 함께 이 문서에 적는다.

## 2. 값의 규칙 (R1, B-02 8번)

| 무엇 | 규칙 | 예 |
|---|---|---|
| 날짜 | 항상 `YYYY-MM-DD` 문자열이다. `Date` 객체로 주고받지 않는다. 서버는 UTC, 폰은 한국 시간이라 `Date`로 바꾸면 하루가 밀린다 | `"2026-11-30"` |
| 주 | 그 주의 월요일 날짜 문자열이다 | `"2026-11-30"` → 2026-11-30(월) ~ 2026-12-06(일) |
| 요일 | `Weekday` 글자다. 숫자를 쓰지 않는다 (0이 일요일인지 월요일인지 헷갈리지 않게) | `"sun"` |
| 끼니, 분류, 상태 | 아래 3장의 영어 글자 값이다. 화면에 보일 한국어 이름("점심", "소")은 fe가 붙인다 | `"lunch"`, `"beef"` |
| 칼로리, 단백질 | 정수 `number`다. 단위는 kcal, g | `720`, `60` |
| 분량 | `number`다. 소수가 있을 수 있다. 재료의 단위로 센 값이다 | 두부 반 모는 `0.5` |
| 없는 값 | `null`이다. `undefined`나 빈 문자열을 쓰지 않는다 | 간식의 주 단백질은 `null` |
| id | 정수 `number`다. 화면은 받은 id를 그대로 돌려보내기만 한다. id의 크기나 순서에 뜻을 두지 않는다 | `12` |
| 시각 | 화면에 넘기지 않는다 (`created_at`은 DB 안에서만 쓴다) | |

`null`이 뜻을 갖는 곳이 세 군데 있다.

| 값 | `null`의 뜻 |
|---|---|
| 재료의 단위 | **분량을 정하지 않는 품목**이다. 김치, 다진마늘, 고추장, 올리브유, 소금·후추. 레시피 폼의 `분량 없음 · 상시 재고`, 설정의 `해제 불가`가 이 품목이다 (`docs/design.md` 4.3, 5.5). 화면에는 이 값을 그대로 주지 않고 "분량을 정하지 않는 품목인지"를 참/거짓으로 골라 준다 (B-18 11번, B-23 1번) |
| 레시피 재료의 분량 | 위 품목이 레시피에 들어 있을 때다. 분량 입력 칸이 없다 |
| 레시피의 주 단백질 | 간식이다 |

## 3. 값 종류 (`domain/`)

DB의 제약, 서버의 입력 검증, 화면의 선택 칸이 같은 목록을 쓴다. 화면에서 선택 칸의 항목을 따로 적지 말고 이 목록을 가져다 쓴다.

| 파일 | 목록 (값) | 타입 | 뜻 |
|---|---|---|---|
| `domain/recipe.ts` | `SLOTS` | `Slot` = `"lunch" \| "dinner" \| "snack"` | 끼니: 점심, 저녁, 간식 |
| `domain/recipe.ts` | `MAIN_PROTEINS` | `MainProtein` = `"beef" \| "pork" \| "chicken" \| "seafood" \| "tofu"` | 주 단백질: 소, 돼지, 닭, 해산물, 두부. 간식은 없다(`null`) |
| `domain/ingredient.ts` | `INGREDIENT_CATEGORIES` | `IngredientCategory` = `"protein" \| "carb" \| "veg_seasoning"` | 장보기 카테고리: 단백질, 탄수화물, 채소·양념 |
| `domain/ingredient.ts` | `INGREDIENT_UNITS` | `IngredientUnit` = `"g" \| "개" \| "모" \| "봉" \| "스쿱" \| "쪽"` | 분량의 단위. 화면에 이 글자 그대로 보인다 |
| `domain/plan.ts` | `PLAN_STATUSES` | `PlanStatus` = `"draft" \| "confirmed"` | 주간 식단: 초안, 확정 |
| `domain/plan.ts` | `PLAN_ITEM_KINDS` | `PlanItemKind` = `"recipe" \| "cheat" \| "eat_out" \| "skip"` | 칸에 든 것: 레시피, 치팅, 외식, 스킵 |
| `domain/settings.ts` | `WEEKDAYS` | `Weekday` = `"mon" \| "tue" \| "wed" \| "thu" \| "fri" \| "sat" \| "sun"` | 요일. 이 순서가 한 주의 순서다 (월요일 시작) |
| `domain/settings.ts` | `CHEAT_SLOTS` | `CheatSlot` = `"lunch" \| "dinner"` | 치팅 끼니로 고를 수 있는 끼니 (Q11) |

예시:

```tsx
import { MAIN_PROTEINS, type MainProtein } from "@/domain/recipe";

const MAIN_PROTEIN_LABELS: Record<MainProtein, string> = {
  beef: "소",
  pork: "돼지",
  chicken: "닭",
  seafood: "해산물",
  tofu: "두부",
};

// 선택 칸의 항목
MAIN_PROTEINS.map((value) => ({ value, label: MAIN_PROTEIN_LABELS[value] }));
```

- `SLOTS`의 순서는 `lunch`, `dinner`, `snack`이다. 하루의 순서(점심 → 간식 → 저녁)가 필요하면 화면에서 정한다. 나머지 목록은 적힌 순서를 선택 칸의 순서로 써도 된다.
- `app/` 안에서는 확장자 없이 import해도 된다. `domain/`과 `db/` 안에서는 `.ts`까지 쓴다.

## 4. 테이블별 타입 (B-02 6번)

DB 스키마는 `db/schema.ts`에 있다. 아래 표는 테이블마다 "컬럼, DB에 저장되는 모양, 코드에서의 타입"이다. 줄 타입(`RecipeRow` 등)은 `db/schema.ts`가 내보내지만 **`db/`와 `data/` 안에서만 쓴다.** 화면은 이 타입을 import하지 않고, `data/` 함수가 돌려주는 화면용 타입을 쓴다 (그 타입은 함수가 생기는 티켓에서 `domain/`에 만들고 이 문서에 적는다).

코드에서의 이름은 DB 컬럼 이름을 camelCase로 바꾼 것이다 (`main_protein` → `mainProtein`).

### recipes (`RecipeRow`)

| 컬럼 | DB | 코드의 타입 | 뜻 |
|---|---|---|---|
| `id` | integer, 자동 번호 | `number` | |
| `name` | text | `string` | 메뉴 이름. 예: `"소고기 등심 + 밥"`. 같은 이름이 점심과 저녁에 따로 있을 수 있다 |
| `slot` | text | `Slot` | 끼니 |
| `main_protein` | text, 비어 있을 수 있음 | `MainProtein \| null` | 간식이면 `null`, 점심·저녁이면 반드시 있다 |
| `kcal` | integer | `number` | 1 이상 |
| `protein_g` | integer | `number` | 0 이상 |
| `is_active` | boolean, 기본 true | `boolean` | 비활성 레시피는 새 생성과 교체 후보에서 빠진다 |
| `created_at` | timestamptz | `Date` | 화면에 넘기지 않는다 |

### ingredients (`IngredientRow`)

| 컬럼 | DB | 코드의 타입 | 뜻 |
|---|---|---|---|
| `id` | integer, 자동 번호 | `number` | |
| `name` | text, 고유 | `string` | 예: `"목살"` |
| `category` | text | `IngredientCategory` | 장보기 카테고리 |
| `unit` | text, 비어 있을 수 있음 | `IngredientUnit \| null` | `null`이면 분량을 정하지 않는 품목 (2장) |
| `is_staple` | boolean, 기본 false | `boolean` | 상시 재고 품목인지. 단위가 없는 재료는 항상 true다 |
| `coupang_query` | text | `string` | 쿠팡 검색어. 예: 목살은 `"돼지 목살 구이용"` |
| `pack_size` | integer[], 비어 있을 수 있음 | `number[] \| null` | 살 수 있는 묶음 크기. 계란 `[10, 15]`, 두부 `[1]`, 현미밥 `[1]`. `null`이면 필요량 그대로 산다. 화면에는 넘기지 않고 구매량을 계산해 준다 (B-16) |

### recipe_ingredients (`RecipeIngredientRow`)

| 컬럼 | DB | 코드의 타입 | 뜻 |
|---|---|---|---|
| `recipe_id` | integer | `number` | |
| `ingredient_id` | integer | `number` | 한 레시피에 같은 재료는 한 줄뿐이다 |
| `amount` | numeric(8,2), 비어 있을 수 있음 | `number \| null` | 재료의 단위로 센 분량. 0보다 크다. 분량을 정하지 않는 품목이면 `null` |

### weekly_plans (`WeeklyPlanRow`)

| 컬럼 | DB | 코드의 타입 | 뜻 |
|---|---|---|---|
| `id` | integer, 자동 번호 | `number` | |
| `week_start` | date, 고유 | `string` (`YYYY-MM-DD`) | 그 주의 월요일. 월요일이 아니면 DB가 거절한다 |
| `status` | text, 기본 draft | `PlanStatus` | |
| `created_at` | timestamptz | `Date` | 화면에 넘기지 않는다 |

### plan_items (`PlanItemRow`)

| 컬럼 | DB | 코드의 타입 | 뜻 |
|---|---|---|---|
| `id` | integer, 자동 번호 | `number` | |
| `plan_id` | integer | `number` | |
| `date` | date | `string` (`YYYY-MM-DD`) | 한 식단의 같은 날 같은 끼니는 한 칸뿐이다 |
| `slot` | text | `Slot` | |
| `recipe_id` | integer, 비어 있을 수 있음 | `number \| null` | `kind`가 `"recipe"`일 때만 있다 |
| `kind` | text | `PlanItemKind` | |

### shopping_checks (`ShoppingCheckRow`)

| 컬럼 | DB | 코드의 타입 | 뜻 |
|---|---|---|---|
| `plan_id` | integer | `number` | 체크는 식단(주)마다 따로다 |
| `ingredient_id` | integer | `number` | |
| `have_at_home` | boolean | `boolean` | 집에 있음 |

### settings (`SettingsRow`)

| 컬럼 | DB | 코드의 타입 | 뜻 |
|---|---|---|---|
| `id` | integer, 항상 1 | `number` | 설정은 한 줄뿐이다. 화면에 넘기지 않는다 |
| `daily_kcal` | integer | `number` | 하루 칼로리 기준 |
| `daily_protein_g` | integer | `number` | 하루 단백질 기준 |
| `cheat_weekday` | text | `Weekday` | 치팅밀 요일 |
| `cheat_slot` | text | `CheatSlot` | 치팅밀 끼니 |

## 5. 시드가 넣는 데이터 (B-03, B-04)

`pnpm db:seed`를 돌리면 아래가 들어간다. 값은 SPEC 4장 그대로다.

- 재료 23개. 상시 재고는 6개(김치, 다진마늘, 단백질 파우더, 고추장, 올리브유, 소금·후추)이고, 그 가운데 단위가 없는 것이 5개다 (단백질 파우더만 단위 `스쿱`이 있다).
- 레시피 19개 (점심 8, 저녁 7, 간식 4). 전부 활성이다.
- 쿠팡 검색어는 재료 이름과 같다. 목살만 `"돼지 목살 구이용"`이다.
- 설정과 식단은 넣지 않는다. 설정 기본값은 B-05에서 들어간다.

알아 둘 이름:

- `"소고기 등심 + 밥"`, `"돼지 목살 구이 + 밥"`, `"차돌박이 숙주볶음 + 밥"`은 점심과 저녁에 각각 있다. 이름이 같아도 id와 칼로리가 다른 별개의 레시피다. 목록에서 key로 이름을 쓰지 말고 id를 쓴다.
- 재료 이름 `"대구(또는 광어)"`, `"소금·후추"`는 SPEC의 표기 그대로다.

## 6. 아직 없는 것

화면이 부를 함수는 아래 티켓에서 생기고, 그때 이 문서에 이름·입력·출력·예시를 적는다.

| 무엇 | 티켓 |
|---|---|
| 설정 읽기·저장, 쓰기 결과 타입과 오류 코드 | B-05 |
| 식단 생성, 하루 판정, 교체 후보 (`domain/` 순수 함수) | B-06 ~ B-12 |
| 주간 식단 불러오기·저장·확정, 끼니 변경 | B-13, B-14 |
| 장보기 합산, 구매량, 쿠팡 링크, "집에 있음" 체크 | B-15 ~ B-17 |
| 레시피 추가·수정·비활성화, 재료 목록 | B-18 |
| "오늘"과 "보여줄 주" 순수 함수 | B-20 |
| E2E 준비물 (오늘 고정, DB 초기화 명령) | B-21 |
| 상시 재고 추가·해제 | B-23 |
