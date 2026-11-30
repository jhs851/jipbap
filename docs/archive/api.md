# be가 fe에게 주는 것 (함수와 타입)

- 작성: be. 2026-11-28에 B-02(DB 스키마), B-03·B-04(시드), B-05(설정), B-06~B-12(식단 생성, 하루 판정, 교체 후보), B-20(오늘과 보여줄 주), B-13(주간 식단 불러오기·새로 짜기·확정), B-14(끼니 변경 저장), B-21(E2E 준비물. 2026-11-29에 E2E용 DB를 PC의 내장형 Postgres로 바꿨다)까지 반영했다. 2026-11-29에 B-24(규칙 9: 한 주 메뉴 반복 2번까지)를 8·10·11장에 반영했다. B-12는 Q5 변경(기준 벗어남인 날의 후보, 11~14번)을 반영했다.
- 2026-11-29에 B-15(장보기 합산의 순수 함수)를 16장에 더했다. 같은 날 B-16(구매량, 쿠팡 링크, 합산 내역, 장보기 화면이 부르는 `getShoppingListView`)을 17장에 더했다. 장보기 읽기 함수는 B-17에서 B-16으로 옮겨 왔다 (2026-11-29 심바 결정). 같은 날 B-17("집에 있음" 체크 저장 `saveShoppingCheck`)을 17장에, E2E용 설정 바꾸기 `updateE2eSettings`를 15장에 더했다.
- 같은 날 B-18(레시피 목록·추가·수정·비활성화, 레시피 폼의 재료 목록)을 18장에 더했다.
- 같은 날 B-23(설정 화면의 상시 재고 품목 추가·해제)을 19장에 더했다.
- 이 문서는 티켓이 끝날 때마다 늘어난다.
- **2026-12-01 B2-24 (v2 Q48·Q49): v1 웹 화면을 걷어냈다 (fe F2-30).** 이 문서의 "화면이 쓰는 것", 서버 컴포넌트·서버 액션·`revalidatePath` 이야기는 v1 웹의 이력이다. 지금 앱(iOS)과 쿠팡 확장이 쓰는 것은 [`docs/api-v2.md`](api-v2.md)다. 함께 바뀐 서버 코드: 장보기 읽기 `getShoppingListView`를 없애고 `getShoppingListViewForApp` 하나만 남겼다(17장, 검색어에 무게가 붙는다), 쿠키 `e2e-today`(`FIXED_TODAY_COOKIE`)를 더는 읽지 않는다(15장), 웹 서버 액션만 쓰던 타입 `SetRecipeActiveInput`을 지웠다(18장), 레시피 주소용 `proxy.ts`를 지웠다(옛 웹 주소는 `next.config.ts`의 rewrites가 안내 한 장으로 보낸다).
- **식단 화면이 쓰는 것**: 주소의 값으로 보여줄 주와 요일을 정하는 `resolveWeekToShow`·`resolveDayToShow`(12장), 한 주를 통째로 받는 `getWeekPlanView`(13장), 쓰기 다섯 가지 `regenerateWeekPlan`·`confirmWeekPlan`·`saveMealSwap`·`saveMealOut`·`releaseMealOut`(13·14장), 설정의 `getSettings`·`saveSettings`(7장). 8장과 10장의 순수 함수는 이 `data/` 함수들이 불러 쓰고, 화면은 그 결과를 받는다.
- **장보기 화면이 쓰는 것**: 한 주의 목록을 통째로 받는 `getShoppingListView`와 "집에 있음" 체크를 저장하는 `saveShoppingCheck`(17장).
- **레시피 화면이 쓰는 것**: 읽기 `getRecipeListView`·`getRecipeFormIngredients`·`getRecipeEditView`, 쓰기 `addRecipe`·`updateRecipe`·`setRecipeActive`(18장).
- **설정 화면이 쓰는 것**: 영양 기준·치팅밀의 `getSettings`·`saveSettings`(7장), 상시 재고 카드의 `getStapleSettingsView`·`setStapleIngredient`(19장).
- E2E 테스트의 준비물(오늘 고정, DB 초기화, 시작 상태 만들기)은 15장에 있다.
- DB를 고치는 사람이 읽을 내용(마이그레이션, RLS, `user_id`)은 [`db/README.md`](../db/README.md)에 있다.

## 1. 원칙

1. **사용자 동작 하나 = `data/` 함수 하나 = DB 트랜잭션 하나** (R7). 서버 액션 하나는 `data/` 함수 하나만 부르면 된다. 함수가 여러 줄을 바꾸더라도 전부 저장되거나 전부 저장되지 않는다. 성공 결과에는 화면이 알려야 할 변화가 들어 있다 (예: 교체로 간식이 함께 바뀌었는지).
2. **`data/`는 서버 전용, `domain/`은 어디서나.** `data/`의 함수는 서버 컴포넌트와 서버 액션에서만 부른다. `domain/`의 타입과 순수 함수는 클라이언트 컴포넌트에서도 import할 수 있다. `db/`는 `app/`에서 import하지 않는다 (린트가 막는다).
3. **화면에는 필요한 값만 고른 평범한 객체를 준다** (R1). DB의 줄을 그대로 넘기지 않는다. 그 객체의 타입은 `domain/`에 둔다.
4. **검증은 서버가 최종이다.** 저장 여부는 `data/` 함수가 정한다. 거절은 예외가 아니라 값으로 돌려주고, 사유는 문구가 아니라 코드다 (R4). 결과의 모양은 6장에 있다.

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
| `domain/plan.ts` | `DAY_SLOTS` | (값은 `Slot`) `"lunch"`, `"snack"`, `"dinner"` | 하루 안에서 끼니의 순서. 주간 식단의 칸이 이 순서로 온다 |
| `domain/day-verdict.ts` | `DAY_STATUSES` | `DayStatus` = `"met" \| "missed" \| "excluded"` | 하루 판정: 기준 충족, 기준 벗어남, 판정 제외 (9장) |
| `domain/day-verdict.ts` | `NUTRITION_GAPS` | `NutritionGap` = `"kcal_low" \| "kcal_high" \| "protein_low"` | 기준에서 벗어난 사유: 칼로리 부족, 칼로리 초과, 단백질 부족 |
| `domain/recipe.ts` | `LIGHT_DINNER_NAMES` | `string[]` | 가벼운 저녁 메뉴의 이름 (규칙 6) |
| `domain/generate-week-plan.ts` | `GENERATE_REFUSALS` | `GenerateRefusal` | 식단을 만들지 못한 이유 (8장) |
| `domain/settings-input.ts` | `SETTINGS_ERROR_CODES` | `SettingsErrorCode` | 설정 저장의 항목별 오류 코드 (7장) |
| `domain/week-period.ts` | `WEEK_PERIODS` | `WeekPeriod` = `"past" \| "current" \| "future"` | 과거 주, 이번 주, 미래 주 (13장) |
| `domain/plan-change.ts` | `PLAN_CHANGE_REFUSALS` | `PlanChangeRefusal` | 식단 쓰기가 거절되는 사유 (13·14장) |
| `domain/recipe-input.ts` | `RECIPE_ERROR_CODES` | `RecipeErrorCode` | 레시피 저장의 항목별·재료 줄별 오류 코드 (18장) |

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

- `SLOTS`의 순서는 `lunch`, `dinner`, `snack`이다. 하루의 순서(점심 → 간식 → 저녁)가 필요하면 `DAY_SLOTS`를 쓴다. 나머지 목록은 적힌 순서를 선택 칸의 순서로 써도 된다.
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

## 5. 시드가 넣는 데이터 (B-03, B-04, B-05)

`pnpm db:seed`를 돌리면 아래가 들어간다. 값은 SPEC 4장 그대로다.

- 재료 23개. 상시 재고는 6개(김치, 다진마늘, 단백질 파우더, 고추장, 올리브유, 소금·후추)이고, 그 가운데 단위가 없는 것이 5개다 (단백질 파우더만 단위 `스쿱`이 있다).
- 레시피 19개 (점심 8, 저녁 7, 간식 4). 전부 활성이다.
- 쿠팡 검색어는 재료 이름과 같다. 셋만 다르다: 목살 `"돼지 목살 구이용"`, 대구(또는 광어) `"대구"`, 현미밥 `"즉석 현미밥"` (대구와 현미밥은 2026-11-28 심바 결정).
- 설정 기본값 한 줄: 1,800 kcal / 165 g, 치팅 일요일 점심 (7장).
- 식단은 넣지 않는다.

알아 둘 이름:

- `"소고기 등심 + 밥"`, `"돼지 목살 구이 + 밥"`, `"차돌박이 숙주볶음 + 밥"`은 점심과 저녁에 각각 있다. 이름이 같아도 id와 칼로리가 다른 별개의 레시피다. 목록에서 key로 이름을 쓰지 말고 id를 쓴다.
- 재료 이름 `"대구(또는 광어)"`, `"소금·후추"`는 SPEC의 표기 그대로다.

## 6. 쓰기 결과의 모양 (B-05, R4, V5)

`data/`의 쓰기 함수는 결과를 값으로 돌려준다. 예외를 던지는 것은 DB 연결 실패 같은 예상 못 한 오류뿐이다.

| 경우 | 돌려주는 값 | 화면이 할 일 |
|---|---|---|
| 저장됨 | `{ ok: true, ... }` (함수마다 화면이 알릴 값이 더 들어 있다) | 결과를 보인다 |
| 규칙에 따라 거절 | `{ ok: false, reason: "코드", ... }` | `reason`으로 `docs/design.md`의 문구를 고른다 |
| 예상 못 한 오류 | `data/` 함수가 예외를 던진다 | fe의 서버 액션이 잡아 `{ ok: false, reason: "unexpected" }`로 바꿔 돌려준다 (`docs/stack.md` 12.2) |

- `reason: "unexpected"`의 타입은 `domain/write-result.ts`의 `UnexpectedFailure`다. 화면에서 따로 정의하지 않고 이 타입을 가져다 쓴다.

```ts
import type { SaveSettingsResult } from "@/domain/settings-input";
import type { UnexpectedFailure } from "@/domain/write-result";

// 서버 액션이 화면에 돌려주는 타입
type SaveSettingsActionResult = SaveSettingsResult | UnexpectedFailure;
```

- 읽기 함수는 실패하면 예외를 던지고, 화면은 오류 화면(`error.tsx`)이 된다.
- 거절 사유 코드는 함수마다 아래 장에 적는다. 지금 있는 것: 설정 저장의 `invalid_input`(7장), 식단 쓰기의 사유(13장의 표 한 곳에 모았다), "집에 있음" 체크 저장의 사유(17장), 레시피 쓰기의 `invalid_input`·`not_found`·`slot_locked`(18장).

## 7. 설정 (B-05)

타입은 `domain/settings.ts`에 있다.

```ts
type NutritionStandard = { dailyKcal: number; dailyProteinG: number };
type Settings = NutritionStandard & { cheatWeekday: Weekday; cheatSlot: CheatSlot };
```

기본값은 시드가 넣는다: `{ dailyKcal: 1800, dailyProteinG: 165, cheatWeekday: "sun", cheatSlot: "lunch" }`. 기준 숫자는 시드(`db/seed/settings.ts`)에만 적혀 있고, 생성·판정 함수는 항상 설정을 입력으로 받는다. 화면에서도 1800이나 165를 적지 말고 `getSettings()`의 값을 쓴다.

### `getSettings()` (`data/settings.ts`, 서버 전용)

| | |
|---|---|
| 입력 | 없음 |
| 출력 | `Promise<Settings>` |
| 실패 | 설정 줄이 없으면(시드를 넣지 않은 DB) 예외를 던진다 |

```ts
const settings = await getSettings();
// { dailyKcal: 1800, dailyProteinG: 165, cheatWeekday: "sun", cheatSlot: "lunch" }
```

### `saveSettings(input)` (`data/settings.ts`, 서버 전용)

| | |
|---|---|
| 입력 | 네 항목이 든 객체. 폼에서 온 값 그대로 넘겨도 된다. `dailyKcal`과 `dailyProteinG`는 숫자나 숫자 모양의 글자(`"1800"`), `cheatWeekday`와 `cheatSlot`은 3장의 글자 값 |
| 출력 | `Promise<SaveSettingsResult>` |
| 저장되는 것 | settings 한 줄뿐이다. 이미 저장된 식단은 바뀌지 않는다. 바뀐 설정은 다음 생성부터 쓰이고, 하루 판정은 부를 때 넘긴 기준으로 계산된다 (Q11) |

```ts
// domain/settings-input.ts (결과 타입도 화면이 가져다 쓸 수 있게 domain/에 있다)
type SaveSettingsResult =
  | { ok: true; settings: Settings }
  | { ok: false; reason: "invalid_input"; errors: SettingsFieldError[] };

type SettingsFieldError = { field: SettingsField; code: SettingsErrorCode };
type SettingsField = "dailyKcal" | "dailyProteinG" | "cheatWeekday" | "cheatSlot";
type SettingsErrorCode = "required" | "not_integer" | "out_of_range" | "invalid_choice";
```

오류 코드와 `docs/design.md` 5.3의 문구:

| 항목 | 코드 | 상황 | 5.3의 문구 |
|---|---|---|---|
| `dailyKcal` | `required` | 비어 있음 (빈 글자, 공백, 값 없음) | 칼로리를 입력해 주세요. |
| `dailyKcal` | `not_integer` | 숫자가 아니거나 정수가 아님 (`"abc"`, `1800.5`, `"1,800"`) | 칼로리는 숫자만 입력해 주세요. |
| `dailyKcal` | `out_of_range` | 1,000~5,000 밖 (0과 음수 포함) | 칼로리는 1,000~5,000 kcal 사이로 입력해 주세요. |
| `dailyProteinG` | `required` / `not_integer` / `out_of_range` | 위와 같다. 범위는 30~400 | 단백질 쪽 문구 |
| `cheatSlot` | `invalid_choice` | 점심·저녁이 아닌 값 | 치팅밀 끼니는 점심이나 저녁만 고를 수 있습니다. |
| `cheatWeekday` | `invalid_choice` | 월~일이 아닌 값 | 5.3에 문구가 없다. 화면에서는 고를 수 없는 값이다 |

- 한 항목에 오류는 하나만 온다. 여러 항목이 잘못되면 항목마다 하나씩 온다. 하나라도 잘못되면 아무것도 저장하지 않는다.
- 쉼표가 든 글자(`"1,800"`)는 받지 않는다. 입력 칸에는 쉼표 없이 보이는 것이 명세다 (`docs/design.md` 5.1).
- 허용 범위는 `domain/settings-input.ts`의 `SETTINGS_LIMITS`에 있다 (`{ dailyKcal: { min: 1000, max: 5000 }, dailyProteinG: { min: 30, max: 400 } }`). 화면의 입력 칸에 범위를 적을 때 가져다 쓴다.
- 같은 파일의 `parseSettingsInput(input)`은 순수 함수라 화면에서 미리 검사하는 데 써도 된다. 저장 여부는 서버가 정한다.

```ts
await saveSettings({ dailyKcal: "2000", dailyProteinG: "165", cheatWeekday: "sun", cheatSlot: "lunch" });
// { ok: true, settings: { dailyKcal: 2000, dailyProteinG: 165, cheatWeekday: "sun", cheatSlot: "lunch" } }

await saveSettings({ dailyKcal: "", dailyProteinG: 401, cheatWeekday: "sun", cheatSlot: "snack" });
// { ok: false, reason: "invalid_input", errors: [
//   { field: "dailyKcal", code: "required" },
//   { field: "dailyProteinG", code: "out_of_range" },
//   { field: "cheatSlot", code: "invalid_choice" } ] }
```

## 8. 식단 생성 (B-06 ~ B-11)

`domain/`의 순수 함수다. DB에 접속하지 않고, 같은 입력과 같은 난수 시드면 항상 같은 식단이 나온다. 화면이 직접 부를 일은 없다. 13장의 `regenerateWeekPlan`이 DB에서 입력을 모아 부르고 결과를 저장한다. 여기에는 그 함수가 주고받는 타입을 적는다.

### 함께 쓰는 타입

```ts
// domain/recipe.ts
type PoolRecipe = {
  id: number;
  name: string;
  slot: Slot;                       // "lunch" | "dinner" | "snack"
  mainProtein: MainProtein | null;  // 간식이면 null
  kcal: number;
  proteinG: number;
  isActive: boolean;
};

// domain/plan.ts
type MealRef = { date: string; slot: Slot };          // 칸 하나를 가리킨다
type PlanItem = MealRef &
  ({ kind: "recipe"; recipeId: number } | { kind: "cheat" | "eat_out" | "skip"; recipeId: null });
type WeekPlan = { weekStart: string; items: readonly PlanItem[] };   // items는 21칸
type FixedMeal = MealRef & { kind: "eat_out" | "skip" };
type WeekBoundary = {
  previousSundayMenuNames: readonly string[];  // 앞 주 일요일의 점심·저녁 메뉴 이름
  nextMondayMenuNames: readonly string[];      // 뒤 주 월요일의 점심·저녁 메뉴 이름
};
const DAY_SLOTS = ["lunch", "snack", "dinner"];  // 하루 안의 순서
```

- `WeekPlan.items`는 날짜순이고 같은 날은 점심 → 간식 → 저녁 순서다 (`DAY_SLOTS`). 3장에서 "하루의 순서는 화면에서 정한다"고 적었던 것은 이 목록을 쓰면 된다.
- `PlanItem`은 DB의 `plan_items`와 같은 규칙이다. `kind`가 `"recipe"`일 때만 `recipeId`가 있다.
- 레시피 풀에는 **비활성 레시피도 넣어 넘긴다.** 저장된 식단에는 비활성 레시피가 남아 있을 수 있어서다 (S5). 새로 고를 때는 활성인 것만 쓴다.
- `WeekBoundary`에는 간식 이름을 넣지 않는다. 그 주의 식단이 저장돼 있지 않으면 빈 배열이다.

### `generateWeekPlan(input)` (`domain/generate-week-plan.ts`)

입력 `GenerateWeekPlanInput`:

| 항목 | 타입 | 뜻 |
|---|---|---|
| `weekStart` | `string` | 만들 주의 월요일. 월요일이 아니면 예외를 던진다 (넘긴 쪽의 실수) |
| `recipes` | `readonly PoolRecipe[]` | 레시피 풀 |
| `settings` | `Settings` | 하루 기준과 치팅 요일·끼니 |
| `fixedMeals` | `readonly FixedMeal[]` | 외식·스킵으로 비워 둘 칸. 그 주 밖의 날짜가 있으면 예외를 던진다. 치팅 칸을 넣어도 그 칸은 치팅으로 남는다 |
| `boundary` | `WeekBoundary` | 규칙 2의 주 경계 검사에 쓴다 (Q1, N3) |
| `seed` | `number` | 난수 시드. 32비트 정수로 바꿔 쓴다 |

출력 `GenerateWeekPlanResult`:

```ts
type GenerateWeekPlanResult =
  | {
      ok: true;
      plan: WeekPlan;                     // 21칸
      days: readonly JudgedDay[];         // 7일의 하루 판정 (날짜순). JudgedDay = { date, verdict } (9장)
      missedDays: readonly JudgedDay[];   // 기준을 맞추지 못한 날. days 가운데 status가 "missed"인 것
    }
  | { ok: false; reason: GenerateRefusal };

type GenerateRefusal = "lunch_recipes_too_few" | "dinner_recipes_too_few" | "not_enough_recipes";
```

거절 사유와 `docs/design.md` 2.6의 문구:

| `reason` | 언제 | 2.6의 문구 |
|---|---|---|
| `lunch_recipes_too_few` | 규칙을 지키는 한 주가 없고, 점심 활성 레시피가 2개 미만이다 | 점심 레시피가 2개 이상 있어야 식단을 짤 수 있습니다. … |
| `dinner_recipes_too_few` | 같은 경우의 저녁 | 저녁 레시피가 2개 이상 있어야 … |
| `not_enough_recipes` | 그 밖에 규칙 1·2·3을 지키는 한 주가 없다 (활성 간식이 없음, 점심·저녁의 주 단백질이 전부 같음 등) | 레시피가 모자라 식단을 짤 수 없습니다. … |

- 거절은 "규칙을 지키는 한 주가 정말 없을 때"만 나온다. 점심 레시피가 1개뿐이어도 채울 점심 칸이 없으면(전부 외식·스킵) 거절하지 않는다.
- 기준을 맞추지 못한 날의 수(B-13 13번)는 `missedDays.length`다.

예시 (시드 풀, 기본 설정, 수요일 저녁 외식, 앞 주 일요일 저녁이 "돼지 목살 구이 + 밥", 난수 시드 42. 레시피 id는 시드 순서대로 1~19라고 본 것이다):

```ts
const result = generateWeekPlan({
  weekStart: "2026-11-30",
  recipes,
  settings: { dailyKcal: 1800, dailyProteinG: 165, cheatWeekday: "sun", cheatSlot: "lunch" },
  fixedMeals: [{ date: "2026-12-02", slot: "dinner", kind: "eat_out" }],
  boundary: { previousSundayMenuNames: ["돼지 목살 구이 + 밥"], nextMondayMenuNames: [] },
  seed: 42,
});

// result.ok === true
// result.plan.items (21칸 가운데 월요일, 수요일, 일요일)
// { date: "2026-11-30", slot: "lunch",  kind: "recipe",  recipeId: 2 }    소고기 안심 + 밥
// { date: "2026-11-30", slot: "snack",  kind: "recipe",  recipeId: 16 }   셰이크 2스쿱 + 바나나
// { date: "2026-11-30", slot: "dinner", kind: "recipe",  recipeId: 9 }    연어 구이 + 밥
// { date: "2026-12-02", slot: "lunch",  kind: "recipe",  recipeId: 7 }    돼지 목살 구이 + 밥
// { date: "2026-12-02", slot: "snack",  kind: "recipe",  recipeId: 18 }
// { date: "2026-12-02", slot: "dinner", kind: "eat_out", recipeId: null }
// { date: "2026-12-06", slot: "lunch",  kind: "cheat",   recipeId: null }
// { date: "2026-12-06", slot: "snack",  kind: "recipe",  recipeId: 17 }
// { date: "2026-12-06", slot: "dinner", kind: "recipe",  recipeId: 11 }   대구 구이 + 밥

// result.days (앞의 3일)
// { date: "2026-11-30", verdict: { kcal: 1665, proteinG: 158, status: "met", reasons: [] } }
// { date: "2026-12-01", verdict: { kcal: 1795, proteinG: 160, status: "met", reasons: [] } }
// { date: "2026-12-02", verdict: { kcal: 940,  proteinG: 80,  status: "excluded", reasons: [] } }

// result.missedDays → []
```

### 생성이 지키는 것

| 규칙 | 생성에서의 뜻 |
|---|---|
| 1 | 점심 칸은 점심 풀, 저녁 칸은 저녁 풀, 간식 칸은 간식 풀의 활성 레시피만 |
| 2 | 이웃한 두 날의 점심·저녁에 같은 메뉴 이름이 없다. 끼니를 가리지 않고, 간식은 보지 않는다. 월요일은 `previousSundayMenuNames`, 일요일은 `nextMondayMenuNames`와도 비교한다 |
| 3 | 같은 날 점심과 저녁의 주 단백질이 다르다 |
| 4 | 한 주 점심·저녁에서 분류별 4회 이하, 풀의 활성 점심·저녁 레시피에 있는 분류는 1회 이상 |
| 5 | 판정 대상 날(세 칸이 모두 레시피)은 기준 충족. 간식은 그 날의 점심·저녁에 맞춰 기준을 맞추는 것 가운데서 무작위로 고른다 |
| 6 | 치팅 칸은 설정의 요일·끼니에 고정. 일요일 저녁은 가벼운 메뉴(`LIGHT_DINNER_NAMES`: "닭가슴살 스테이크 + 밥", "대구 구이 + 밥")를 먼저 고른다. 치팅 요일과 상관없이 일요일이다 |
| 7 | `fixedMeals`의 칸은 비워 두고 나머지만 채운다 |
| 9 | 한 주 점심·저녁에서 같은 메뉴 이름은 2번까지 (B-24). 점심과 저녁에 같은 이름("돼지 목살 구이 + 밥" 등)은 합쳐 세고, 간식은 세지 않는다. 되도록 지키는 규칙이라 지킬 수 없으면 반복이 가장 적은 한 주를 고른다 (11장) |

알아 둘 것:

- 판정 제외인 날(치팅·외식·스킵이 있는 날)의 간식은 규칙 5가 없어서 활성 간식 가운데 아무것이나 나온다.
- 가벼운 메뉴는 스키마에 표시가 없어 **이름**으로 가린다. 레시피 이름을 바꾸면 가벼운 메뉴로 보지 않는다.
- 규칙 2는 이웃한 날만 본다. 한 주 안의 반복은 규칙 9가 2번까지로 막는다. 그래서 월·수에 같은 메뉴는 나올 수 있어도 월·수·금에는 (규칙 9를 양보해야 하는 경우가 아니면) 나오지 않는다.
- 이 예시 값은 B-24에서 규칙 9를 넣으며 다시 뽑은 것이다. 규칙이 바뀌면 같은 시드라도 다른 식단이 나온다. 화면 테스트가 특정 시드의 식단을 외워 두면 안 된다.
- 입력과 출력의 모양은 B-24에서 바뀌지 않았다.

## 9. 하루 판정 (B-08)

`domain/day-verdict.ts`. 순수 함수라 클라이언트 컴포넌트에서 불러도 된다. 화면이 합계나 범위를 따로 계산하지 않는다.

```ts
type NutritionGap = "kcal_low" | "kcal_high" | "protein_low";   // 칼로리 부족 / 칼로리 초과 / 단백질 부족
type DayStatus = "met" | "missed" | "excluded";                 // 기준 충족 / 기준 벗어남 / 판정 제외
type NutritionTotals = { kcal: number; proteinG: number };
type DayVerdict = NutritionTotals & { status: DayStatus; reasons: readonly NutritionGap[] };
type JudgedMeal =
  | { kind: "recipe"; recipe: NutritionTotals }
  | { kind: "cheat" | "eat_out" | "skip"; recipe: null };
```

### `judgeDay(meals, standard)`

| | |
|---|---|
| 입력 | `meals`: 그 날의 세 끼(`JudgedMeal[]`). `standard`: `NutritionStandard` (설정의 현재 기준) |
| 출력 | `DayVerdict`. 합계는 어느 경우에나 들어 있다 |

- 기준 충족: 칼로리가 기준의 90%~110%(경계 포함), 단백질이 기준의 90% 이상. 단백질 상한은 없다 (S2).
- `reasons`는 `status`가 `"missed"`일 때만 들어 있다. 칼로리와 단백질이 둘 다 벗어나면 둘 다 들어 있고, 순서는 칼로리 다음 단백질이다.
- 치팅·외식·스킵이 하나라도 있으면 `"excluded"`다. 그 칸은 합계에서 0으로 센다 (Q4).
- `docs/design.md` 1.8의 표시와 맞추면: `met` → 기준 충족, `["kcal_low"]` → 칼로리 부족(`칼↓`), `["kcal_high"]` → 칼로리 초과(`칼↑`), `["protein_low"]` → 단백질 부족(`단↓`), 사유 둘 → `칼단`, `excluded` → 판정 제외.
- 설정을 바꾼 뒤에는 새 기준을 넘겨 다시 부르면 된다. 저장된 판정 결과는 없다 (Q11).

```ts
judgeDay(
  [
    { kind: "recipe", recipe: { kcal: 650, proteinG: 53 } },   // 소고기 안심 + 밥
    { kind: "recipe", recipe: { kcal: 340, proteinG: 50 } },   // 셰이크 2스쿱 + 바나나
    { kind: "recipe", recipe: { kcal: 695, proteinG: 58 } },   // 돼지 목살 구이 + 밥 (저녁)
  ],
  { dailyKcal: 1800, dailyProteinG: 165 },
);
// { kcal: 1685, proteinG: 161, status: "met", reasons: [] }

// 간식이 셰이크 1스쿱 + 바나나(220 / 25)면
// { kcal: 1565, proteinG: 136, status: "missed", reasons: ["kcal_low", "protein_low"] }

// 저녁이 외식이면
// { kcal: 990, proteinG: 103, status: "excluded", reasons: [] }
```

### 그 밖의 함수

| 함수 | 파일 | 하는 일 |
|---|---|---|
| `findNutritionGaps(totals, standard)` | `domain/day-verdict.ts` | 합계 하나를 기준과 비교해 사유 목록을 돌려준다. 빈 배열이면 기준 충족 |
| `judgeWeekPlan(plan, recipes, standard)` | `domain/judge-week-plan.ts` | 주간 식단의 날짜마다 `{ date, verdict }`를 돌려준다 (날짜순). `recipes`에는 식단에 든 레시피가 모두 있어야 한다 |

## 10. 교체 후보와 외식·스킵 표시 (B-12, B-11 5번)

`domain/`의 순수 함수다. 화면은 후보 목록을 주간 식단과 함께 받는다 (R2, 13장의 `getWeekPlanView`가 칸마다 붙여 준다). 저장은 14장이다. 화면이 이 장의 함수를 직접 부를 일은 없다. 후보가 어떤 규칙으로 나오는지 알아 두려고 읽는다.

### `findSwapCandidates(input)` (`domain/swap-candidates.ts`)

입력 `FindSwapCandidatesInput`:

| 항목 | 타입 | 뜻 |
|---|---|---|
| `plan` | `WeekPlan` | 지금 식단 |
| `target` | `MealRef` | 바꿀 칸. 식단에 없는 칸이면 예외를 던진다 |
| `recipes` | `readonly PoolRecipe[]` | 레시피 풀. 식단에 든 레시피(비활성 포함)가 모두 있어야 한다 |
| `standard` | `NutritionStandard` | 설정의 현재 기준 |
| `boundary` | `WeekBoundary` | 주 경계 (월요일, 일요일 칸에서 쓴다) |

출력:

```ts
type SwapCandidatesResult =
  | { ok: true; candidates: readonly SwapCandidate[] }   // 없으면 빈 배열
  | { ok: false; reason: "cheat_cell" };                 // 치팅 칸은 교체할 수 없다

type SwapCandidate = {
  recipeId: number;
  snackChange: { fromRecipeId: number; toRecipeId: number } | null;
  staysMissed: boolean;   // 넣은 뒤에도 그 날이 기준 벗어남인지 (B-12 13번)
};
```

후보가 지키는 것 (Q5, Q5 변경):

- 같은 끼니 풀의 활성 레시피이고, 지금 들어 있는 레시피가 아니다.
- 규칙 2: 전날과 다음 날의 점심·저녁에 같은 이름이 없다. 월요일은 앞 주 일요일, 일요일은 뒤 주 월요일과 비교한다.
- 규칙 3: 같은 날의 다른 끼니(점심 ↔ 저녁)와 주 단백질이 겹치지 않는다.
- 규칙 5는 그 날이 **지금** 어떤 상태인지에 따라 다르다.

| 그 날의 지금 상태 | 후보가 되는 조건 | `staysMissed` |
|---|---|---|
| 기준 충족 | 넣은 뒤에도 기준 충족이다. 지금 간식으로 안 되면 간식을 바꿔서 되는 경우까지 후보이고, 그때 `snackChange`에 바뀔 간식이 들어 있다 (B-12 5·12번) | 항상 `false` |
| 기준 벗어남 | 넣은 뒤 기준 충족이 되거나, 넣은 뒤의 "벗어난 정도"가 지금 이하다. 같은 경우도 후보다. 지금보다 멀어지는 레시피는 후보가 아니다 (B-12 11번) | 기준 충족이 되면 `false`, 여전히 벗어남이면 `true` |
| 판정 제외 (넣은 뒤에도 치팅·외식·스킵이 남는 날) | 규칙 5를 적용하지 않는다 (Q4) | 항상 `false` |
| 그 칸이 외식·스킵 (다시 채울 때) | 견줄 "지금"이 없어서 규칙 2·3을 지키는 레시피가 모두 나온다 | 넣은 뒤의 판정대로 |

- "벗어난 정도"는 생성이 가장 가까운 조합을 고를 때 쓰는 값과 같다 (11장. 칼로리가 범위를 벗어난 비율과 단백질이 하한에 못 미친 비율을 더한 값).
- **간식을 함께 바꾸는 경우** (B-12 14번): 간식은 **그 날을 기준 충족으로 만들 수 있을 때만** 함께 바꾼다. 바뀔 간식은 기준을 맞추는 활성 간식 가운데 하루 칼로리가 기준 칼로리에 가장 가까운 것이다. 기준 벗어남인 날에서도 같다: 후보를 넣고 간식을 바꾸면 기준 충족이 되는 경우에만 `snackChange`가 들어 있고 `staysMissed`는 `false`다. 넣어도 기준 벗어남으로 남는 후보(`staysMissed: true`)는 간식을 건드리지 않으며 `snackChange`는 항상 `null`이다. 그런 날의 간식은 간식 칸의 후보로 따로 바꾼다.
- 간식 칸의 후보에는 규칙 2·3이 없다. 규칙 5만 위 표대로 본다.
- 규칙 4, 규칙 6(가벼운 저녁), 규칙 9(한 주 메뉴 반복 2번까지)는 적용하지 않는다 (B-24 9번). 이미 한 주에 2번 든 메뉴도 후보에 나온다.
- **순서**: 넣으면 기준 충족이 되는 후보(`staysMissed: false`)가 먼저, 넣어도 기준 벗어남인 후보(`true`)가 그 뒤다. 각 묶음 안에서는 풀에 적힌 순서다 (`recipes`의 순서). `docs/design.md` 2.6 "기준 벗어남인 날의 교체" 2번의 순서 그대로라서 화면은 받은 순서대로 그리면 된다. 무작위가 없어서 같은 입력이면 같은 목록이다.

```ts
findSwapCandidates({
  plan,                                           // 위 8장 예시의 식단
  target: { date: "2026-11-30", slot: "lunch" },  // 월요일 점심 (지금 제육볶음 + 밥)
  recipes,
  standard: { dailyKcal: 1800, dailyProteinG: 165 },
  boundary: { previousSundayMenuNames: ["돼지 목살 구이 + 밥"], nextMondayMenuNames: [] },
});
// { ok: true, candidates: [
//   { recipeId: 2, snackChange: null, staysMissed: false },   소고기 안심 + 밥
//   { recipeId: 4, snackChange: null, staysMissed: false },   오징어볶음 + 밥
//   { recipeId: 5, snackChange: null, staysMissed: false },   차돌박이 숙주볶음 + 밥
//   { recipeId: 6, snackChange: null, staysMissed: false } ]  두부 김치찌개 + 밥
// }
// "돼지 목살 구이 + 밥"은 앞 주 일요일 저녁과 같은 이름이라 없다.

// 간식이 함께 바뀌는 후보의 모양
// { recipeId: 3, snackChange: { fromRecipeId: 19, toRecipeId: 16 }, staysMissed: false }
//   제육볶음 + 밥을 넣으면 셰이크 1스쿱 + 삶은 계란 → 셰이크 2스쿱 + 바나나

// 기준 단백질 200 g에서 제육볶음(45 g) + 2스쿱 바나나 + 연어 구이인 날(150 g, 단백질 부족)의 점심 후보
// { recipeId: 1, snackChange: null, staysMissed: true }   소고기 등심 + 밥 (165 g이 된다. 여전히 부족하지만 가까워진다)

// 치팅 칸
// { ok: false, reason: "cheat_cell" }
```

**알아 둘 동작**

- 하루 기준이 풀로는 맞출 수 없는 값이면(예: 단백질 200 g) 판정 대상 날은 전부 기준 벗어남이다. 그 날의 후보는 "지금보다 멀어지지 않는 레시피"이고 전부 `staysMissed: true`다. 화면은 `docs/design.md` 2.6의 안내 상자("이 날은 어떤 메뉴로 바꿔도 하루 기준을 맞출 수 없습니다…")를 보이게 된다.
- 그런 날에도 후보가 0개일 수 있다. 지금 메뉴가 이미 가장 가까운 선택일 때다 (예: 단백질이 가장 많은 점심이 들어 있을 때). 화면은 2.6의 "지금보다 멀어지지 않는 다른 메뉴가 없습니다" 쪽 문구를 보인다.
- 기준 충족인 날의 후보는 예전과 같다. 넣으면 기준 벗어남이 되는 레시피는 간식을 바꿔도 안 되면 후보에 없다.

### `chooseRefill(input)` (`domain/refill-meal.ts`)

외식·스킵 표시를 해제할 때 그 칸에 넣을 레시피 하나를 고른다 (Q8, Q5 변경, N11). 입력은 `findSwapCandidates`와 같고 `target`이 외식·스킵 칸이다. 14장의 `releaseMealOut`이 쓴다.

- 규칙 2·3을 지키는 레시피 가운데 **넣은 뒤 그 날의 벗어난 정도가 가장 작은 것**이다. 기준을 맞추는 레시피가 있으면 그 가운데서 나온다.
- 같으면 간식을 바꾸지 않아도 되는 것, 그다음은 풀에서 앞선 것이다. 무작위가 없다.
- 넣은 뒤에도 판정 제외인 날이면 규칙 2·3을 지키는 것 가운데 풀에서 앞선 것이다.
- 출력은 `{ ok: true; candidate: SwapCandidate | null }` 또는 `{ ok: false; reason: "cheat_cell" }`다. `candidate`가 `null`이면 규칙 2·3을 지키는 레시피가 하나도 없다 (해제 거절).

### `markMealOut(plan, target, kind)` (`domain/mark-meal-out.ts`)

| | |
|---|---|
| 입력 | `plan`: `WeekPlan`. `target`: `MealRef`. `kind`: `"eat_out"` 또는 `"skip"` |
| 출력 | `{ ok: true; plan: WeekPlan }` 또는 `{ ok: false; reason: "cheat_cell" }` |

- 그 칸만 `kind`로 바뀌고 `recipeId`가 `null`이 된다. 다른 20칸은 그대로다. 나머지를 다시 짜지 않는다 (B-11 5번).
- 받은 식단은 바꾸지 않고 새 식단을 돌려준다. 치팅 칸은 표시할 수 없다.

## 11. 규칙의 우선순위 (B-10 7번, Q4)

조건을 전부 만족하는 한 주가 없을 때 무엇을 지키고 무엇을 포기하는지다.

| 순서 | 규칙 | 지킬 수 없으면 |
|---|---|---|
| 반드시 | 규칙 1(끼니별 풀), 규칙 2(이틀 연속 금지), 규칙 3(같은 날 주 단백질), 규칙 7(외식·스킵 칸), 치팅 고정 | **식단을 만들지 않는다.** `{ ok: false, reason }`을 돌려준다 (8장의 거절 사유) |
| 1 | 규칙 5 (하루 기준) | 기준을 맞추지 못하는 날의 수가 가장 적은 한 주를 고르고, 그 수가 같으면 벗어난 정도의 합이 가장 작은 한 주를 고른다. 못 맞춘 날은 `missedDays`에 사유와 함께 들어간다 |
| 2 | 규칙 4 (단백질 고르게) | 어긴 횟수가 가장 적은 한 주를 고른다. 어긴 횟수는 "4회를 넘긴 횟수의 합 + 한 번도 안 나온 분류의 수"다. 결과에 따로 표시하지 않는다 |
| 3 | 규칙 6의 가벼운 저녁 | 일요일 저녁에 다른 저녁 레시피를 넣는다. 결과에 따로 표시하지 않는다 |
| 4 | 규칙 9 (메뉴 반복 2번까지) | 위 규칙을 같은 수준으로 지키는 한 주 가운데 "2번을 넘긴 반복"이 가장 적은 한 주를 고른다. 넘긴 반복은 메뉴마다 (횟수 − 2)를 더한 값이다 (예: 같은 메뉴 4번이면 2). 거절하지 않고, 결과에 따로 표시하지 않으며, `missedDays`에도 영향이 없다 (B-24) |

- 아래 순서의 규칙을 지키려고 위 순서의 규칙을 깨지 않는다. 예: 두부 레시피를 넣으면 그 날 기준이 깨질 때는 두부를 넣지 않는다 (규칙 5 > 규칙 4). 일요일 저녁에 닭가슴살을 넣으면 닭이 한도를 더 넘길 때는 다른 저녁을 넣는다 (규칙 4 > 규칙 6).
- 규칙 9가 양보되는 예 (B-24): 하루 단백질 기준을 185 g으로 올리면 시드 풀에서 기준을 맞추는 점심·저녁 조합이 적어 같은 메뉴를 3번 넘게 써야 한다. 이때 기준(규칙 5)을 지키고 반복을 받아들인다. 활성 저녁 레시피가 3개뿐이면 저녁 7칸을 채우려고 하나는 3번 나온다.
- 규칙 9도 탐색 횟수 한도 안에서 찾는다. 위의 "한 가지 한계"와 같이, 풀이 아주 커지면 지킬 수 있는데도 반복이 하나 더 생길 수 있다. 그때도 앞 순서의 규칙은 깨지지 않는다.
- "벗어난 정도"는 칼로리가 범위를 벗어난 비율과 단백질이 하한에 못 미친 비율을 더한 값이다.
- 한 가지 한계: 규칙 4와 6을 맞추는 한 주를 찾는 일에는 탐색 횟수의 한도가 있다. 시드 풀 크기에서는 한도에 닿지 않아 항상 위 표대로다. 풀이 수십 개로 커지고 규칙 4를 지키는 한 주가 아주 드문 경우에는, 지킬 수 있는데도 규칙 4나 6을 한 단계 더 포기할 수 있다. 그때도 "반드시"와 규칙 5는 깨지지 않는다.
- 교체 후보(10장)에는 규칙 2·3·5만 적용한다. 규칙 4·6·9는 생성할 때만 본다 (Q5, B-24 9번). 그래서 이미 2번 든 메뉴도 후보에 나오고, 외식·스킵 해제(`chooseRefill`)도 규칙 9를 보지 않는다. 이미 기준 벗어남인 날의 후보와 외식·스킵 해제는 같은 "벗어난 정도"로 "지금보다 멀어지지 않는가", "어느 것이 가장 가까운가"를 잰다 (Q5 변경, N11).

## 12. 오늘과 보여줄 주 (B-20)

전부 `domain/`의 순수 함수다. 클라이언트 컴포넌트에서도 쓸 수 있다.

### `todayInKorea(now)` (`domain/today.ts`)

| | |
|---|---|
| 입력 | `now`: `Date` (현재 시각) |
| 출력 | `string`. 그 시각의 한국 날짜 `YYYY-MM-DD` (S4) |

```ts
todayInKorea(new Date("2026-12-05T15:00:00Z")); // "2026-12-06" (한국 시간 12월 6일 0시)
todayInKorea(new Date("2026-12-05T14:59:59Z")); // "2026-12-05"
```

- 실행하는 곳의 시간대와 상관없이 같은 값이 나온다. 서버(UTC)와 폰(한국 시간)이 같은 함수를 쓴다 (R3).
- **브라우저**에서는 `todayInKorea(new Date())`를 쓴다. 오래 열어 둔 탭이 날짜가 바뀐 것을 알아차리는 데 쓴다.
- **서버**에서는 이 함수를 직접 부르지 않고 `getToday()`(`data/today.ts`, 서버 전용, `Promise<string>`)를 쓴다. Cache Components에서 "지금"을 읽을 때 필요한 처리(`io()`)와 E2E의 오늘 고정(15장)이 그 안에 들어 있다. 다만 화면이 `getToday()`를 따로 부를 일은 거의 없다. `getWeekPlanView`의 결과에 `today`가 들어 있다 (13장).

### `resolveWeekToShow(input)` (`domain/week-to-show.ts`)

주소에 실린 주를 그대로 보여줄지, 오늘이 속한 주로 돌릴지 정한다 (N2, N6, F5).

| 입력 항목 | 타입 | 뜻 |
|---|---|---|
| `weekInUrl` | `unknown` | 주소에 실린 주. 없으면 `null`이나 `undefined`. 주소에서 읽은 값을 검사 없이 그대로 넘긴다 |
| `pickedOn` | `unknown` | 그 주를 고른 날 (그때의 한국 날짜). 주를 넘길 때 화면이 오늘 날짜를 함께 기록해 둔 값이다 |
| `today` | `string` | 오늘 (한국 날짜) |

출력: `string`. 보여줄 주의 월요일.

| 경우 | 결과 |
|---|---|
| `pickedOn`이 오늘과 같고 `weekInUrl`이 날짜다 | 그 날짜가 속한 주의 월요일 (월요일이 아니어도 맞춘다) |
| `pickedOn`이 오늘과 다르다 (날짜가 바뀌었다) | 오늘이 속한 주 |
| `weekInUrl`이 없거나 날짜 모양이 아니다 (`"abc"`, `"2026-13-45"`, 빈 값, 배열) | 오늘이 속한 주. 오류를 내지 않는다 |
| **주는 있는데 `pickedOn`이 없거나 날짜 모양이 아니다** (B-20 10번) | **오늘이 속한 주.** 같은 날에 골랐다고 확인할 수 없으면 날짜가 바뀐 것으로 본다. 주만 실린 옛 북마크는 오늘 주로 열린다 (N2) |

```ts
resolveWeekToShow({ weekInUrl: "2026-12-07", pickedOn: "2026-12-06", today: "2026-12-06" }); // "2026-12-07"
resolveWeekToShow({ weekInUrl: "2026-12-14", pickedOn: "2026-12-02", today: "2026-12-03" }); // "2026-11-30"
resolveWeekToShow({ weekInUrl: "2026-12-09", pickedOn: "2026-12-06", today: "2026-12-06" }); // "2026-12-07"
resolveWeekToShow({ weekInUrl: "abc",        pickedOn: "2026-12-06", today: "2026-12-06" }); // "2026-11-30"
resolveWeekToShow({ weekInUrl: null,         pickedOn: null,         today: "2026-12-06" }); // "2026-11-30"
resolveWeekToShow({ weekInUrl: "2026-12-14", pickedOn: null,         today: "2026-12-06" }); // "2026-11-30"
```

- 값을 주소에 둘지 브라우저 저장소에 둘지는 fe가 정한다 (F-12). 어디에 두든 읽은 값을 이 함수에 넘기면 된다.
- 결과는 항상 월요일이라 `getWeekPlanView`에 그대로 넘길 수 있다.

### `resolveDayToShow(input)` (`domain/week-to-show.ts`)

요일 줄에서 골라져 있을 날짜를 정한다 (N8, `docs/design.md` 1.2). 주와 같은 규칙이다. B-20의 인수 조건에는 없지만 같은 판단을 화면에서 다시 만들지 않게 함께 둔다.

| 입력 항목 | 타입 | 뜻 |
|---|---|---|
| `weekStart` | `string` | 보여줄 주 (`resolveWeekToShow`의 결과) |
| `dayInUrl` | `unknown` | 주소에 실린 고른 날짜 |
| `pickedOn` | `unknown` | 그 요일을 고른 날 |
| `today` | `string` | 오늘 |

출력: `string`. `dayInUrl`이 오늘 고른 값이고 `weekStart` 주 안의 날짜면 그 날짜다. 아니면 그 주의 기본 요일이다: 이번 주는 오늘, 다른 주는 월요일.

```ts
resolveDayToShow({ weekStart: "2026-12-07", dayInUrl: "2026-12-10", pickedOn: "2026-12-06", today: "2026-12-06" }); // "2026-12-10"
resolveDayToShow({ weekStart: "2026-11-30", dayInUrl: "2026-12-01", pickedOn: "2026-12-05", today: "2026-12-06" }); // "2026-12-06"
resolveDayToShow({ weekStart: "2026-12-07", dayInUrl: null,         pickedOn: null,         today: "2026-12-06" }); // "2026-12-07"
```

### 날짜 계산 (`domain/date.ts`)

| 함수 | 하는 일 | 예 |
|---|---|---|
| `weekStartOf(date)` | 그 날짜가 속한 주의 월요일 (B-13 2번) | `"2026-12-03"` → `"2026-11-30"`, `"2026-11-29"` → `"2026-11-23"` |
| `addDays(date, days)` | 며칠 뒤(음수면 며칠 전). 이전 주는 `addDays(weekStart, -7)`, 다음 주는 `addDays(weekStart, 7)` | `("2026-11-30", 7)` → `"2026-12-07"` |
| `weekDates(weekStart)` | 그 주의 7일 (월~일). 로딩 중에 요일 줄의 날짜를 먼저 그릴 때 쓴다 | |
| `weekdayOf(date)` | 그 날짜의 요일 (`Weekday`) | `"2026-12-06"` → `"sun"` |
| `isDateString(value)` | 있는 날짜의 `YYYY-MM-DD`인지 | `"2026-02-30"` → `false` |
| `isWeekStart(value)` | 주 값(월요일 날짜)인지. 앱용 API가 주소의 주를 검사할 때 쓴다 (B2-01, `docs/api-v2.md` 2.6) | `"2026-11-30"` → `true`, `"2026-12-06"`·`"abc"` → `false` |

`isDateString`·`isWeekStart`를 뺀 함수는 날짜 모양이 아닌 값을 받으면 예외를 던진다. 주소에서 읽은 값은 먼저 `resolveWeekToShow`·`resolveDayToShow`를 거친다.

## 13. 주간 식단: 불러오기, 새로 짜기, 확정 (B-13)

`data/week-plan.ts`. 서버 전용이다. 타입은 `domain/week-plan-view.ts`와 `domain/plan-change.ts`에 있어 클라이언트 컴포넌트가 가져다 쓸 수 있다.

### `getWeekPlanView(weekStart)`

| | |
|---|---|
| 입력 | `weekStart`: 그 주의 월요일 (`resolveWeekToShow`의 결과). 월요일 날짜가 아니면 예외를 던진다 |
| 출력 | `Promise<WeekPlanView>` |
| 실패 | DB 오류면 예외를 던진다 (오류 화면) |

식단 화면이 한 주를 그리는 데 필요한 값이 한 번에 온다. 화면은 합계, 판정, 교체 후보, 과거 주 여부를 다시 계산하지 않는다.

```ts
type WeekPlanView = {
  weekStart: string;            // 그 주의 월요일
  today: string;                // 서버가 구한 오늘 (한국 날짜). 오늘 강조에 쓴다
  period: WeekPeriod;           // "past" | "current" | "future". 과거 주는 보기 전용이다 (N1)
  weeksFromToday: number;       // 이번 주 0, 다음 주 1, 지난주 -1, 3주 전 -3 (주 라벨에 쓴다)
  standard: NutritionStandard;  // 설정의 지금 기준 { dailyKcal, dailyProteinG } (요약의 "기준 1,800 kcal · 165 g")
  plan: null | {                // 저장된 식단이 없으면 null ("식단 없음". 오류가 아니다)
    status: PlanStatus;         // "draft" | "confirmed"
    days: readonly DayView[];   // 월~일 7일
  };
};

type DayView = {
  date: string;
  weekday: Weekday;
  verdict: DayVerdict;          // 하루 합계와 판정 (9장). 설정의 지금 기준으로 계산한 값이다 (Q11)
  meals: readonly MealView[];   // 점심, 간식, 저녁 순서의 세 칸
};

type MealView = { date: string; slot: Slot; locked: MealLock | null } & (
  | { kind: "recipe"; recipe: MealRecipeView; swapCandidates: readonly SwapCandidateView[] }
  | { kind: "cheat" | "eat_out" | "skip"; recipe: null }
);

type MealLock = "past_week" | "cheat_cell";   // 그 칸을 바꿀 수 없는 이유. 바꿀 수 있으면 null
type MealRecipeView = { id: number; name: string; kcal: number; proteinG: number };
type SwapCandidateView = {
  recipe: MealRecipeView;
  snackChange: { from: MealRecipeView; to: MealRecipeView } | null;   // 간식이 함께 바뀌는 후보에만 있다
  staysMissed: boolean;                                               // 넣은 뒤에도 그 날이 기준 벗어남인지 (10장)
};
```

- `locked`: 과거 주의 칸은 전부 `"past_week"`다. 이번 주와 미래 주에서는 치팅 칸만 `"cheat_cell"`이고 나머지는 `null`이다. 화면은 `locked`가 `null`인 칸에만 버튼을 보이면 된다. 쓰기 함수가 그 칸에 돌려줄 거절 사유와 같은 값이다.
- `swapCandidates`: 레시피 칸마다 온다 (R2). 내용과 순서는 10장의 `findSwapCandidates`와 같다. 없으면 빈 배열이다. 과거 주에서는 구하지 않아 항상 빈 배열이다. 교체 시트를 열 때 서버를 부르지 않는다. 쓰기 뒤에 화면을 다시 그리면 바뀐 식단 기준의 후보가 온다.
- 외식·스킵 칸에는 후보가 없다. 해제하면 서버가 레시피를 골라 넣는다 (14장).
- 식단이 없는 주도 `period`, `weeksFromToday`, `standard`, `today`는 온다.
- 레시피가 나중에 비활성화됐어도 저장된 식단의 칸에는 그대로 온다 (S5).

```ts
const view = await getWeekPlanView("2026-11-30");   // 오늘이 2026-12-02일 때
// {
//   weekStart: "2026-11-30", today: "2026-12-02", period: "current", weeksFromToday: 0,
//   standard: { dailyKcal: 1800, dailyProteinG: 165 },
//   plan: { status: "draft", days: [
//     { date: "2026-11-30", weekday: "mon",
//       verdict: { kcal: 1685, proteinG: 161, status: "met", reasons: [] },
//       meals: [
//         { date: "2026-11-30", slot: "lunch", kind: "recipe", locked: null,
//           recipe: { id: 2, name: "소고기 안심 + 밥", kcal: 650, proteinG: 53 },
//           swapCandidates: [
//             { recipe: { id: 1, name: "소고기 등심 + 밥", kcal: 720, proteinG: 60 }, snackChange: null, staysMissed: false },
//             ... ] },
//         { date: "2026-11-30", slot: "snack", kind: "recipe", locked: null, recipe: {...}, swapCandidates: [...] },
//         { date: "2026-11-30", slot: "dinner", kind: "recipe", locked: null, recipe: {...}, swapCandidates: [...] },
//       ] },
//     { date: "2026-12-01", weekday: "tue", verdict: { kcal: 980, proteinG: 100, status: "excluded", reasons: [] },
//       meals: [ ..., { date: "2026-12-01", slot: "dinner", kind: "eat_out", locked: null, recipe: null } ] },
//     ...
//     { date: "2026-12-06", weekday: "sun", verdict: { ..., status: "excluded", reasons: [] },
//       meals: [ { date: "2026-12-06", slot: "lunch", kind: "cheat", locked: "cheat_cell", recipe: null }, ... ] },
//   ] },
// }

await getWeekPlanView("2026-09-21");
// { weekStart: "2026-09-21", today: "2026-12-02", period: "past", weeksFromToday: -10, standard: {...}, plan: null }
```

### `regenerateWeekPlan(weekStart)` (새로 짜기)

| | |
|---|---|
| 입력 | `weekStart`: 그 주의 월요일 |
| 출력 | `Promise<RegenerateWeekPlanResult>` |

```ts
type RegenerateWeekPlanResult =
  | { ok: true; missedDayCount: number }   // 기준을 맞추지 못한 날의 수 (2.6의 알림 "{N}일")
  | { ok: false; reason: "invalid_input" | "past_week" | "confirmed_week"
                       | "lunch_recipes_too_few" | "dinner_recipes_too_few" | "not_enough_recipes" };
```

- 식단이 없는 주면 초안을 만들고, 초안이 있으면 새 결과로 바꾼다. 그 주의 식단은 항상 하나다.
- 기존 초안의 외식·스킵 칸은 새 식단에서도 그대로다 (Q8). 치팅 칸은 지금 설정의 요일·끼니에 놓인다.
- 앞 주 일요일과 뒤 주 월요일에 저장된 메뉴(초안이든 확정이든)와 겹치지 않게 짠다 (N3).
- 이번 주와 모든 미래 주에서 된다. 과거 주(`past_week`)와 확정된 주(`confirmed_week`)는 거절한다. 거절되면 아무것도 바뀌지 않는다.
- 난수 시드는 이 함수가 매번 새로 뽑는다. 누를 때마다 다른 식단이 나온다.
- `missedDayCount`가 0이 아니면 2.6의 알림을 보인다. 기본 설정과 시드 풀이면 0이고, 기준 단백질을 200 g으로 두면 6이다.

### `confirmWeekPlan(weekStart)` (확정)

```ts
type ConfirmWeekPlanResult =
  | { ok: true }
  | { ok: false; reason: "invalid_input" | "past_week" | "no_plan" };
```

- 초안을 확정으로 바꾼다. 칸은 바뀌지 않는다. 이미 확정된 주면 그대로 두고 `{ ok: true }`다 (두 번 눌려도 된다).

```ts
await regenerateWeekPlan("2026-12-07");   // { ok: true, missedDayCount: 0 }
await confirmWeekPlan("2026-12-07");      // { ok: true }
await regenerateWeekPlan("2026-12-07");   // { ok: false, reason: "confirmed_week" }
await regenerateWeekPlan("2026-11-23");   // { ok: false, reason: "past_week" }  (오늘이 2026-12-02일 때)
```

### 식단 쓰기의 거절 사유와 문구

13·14장의 쓰기 다섯 가지가 돌려주는 `reason`이다 (`domain/plan-change.ts`의 `PlanChangeRefusal`, 식단 생성의 `GenerateRefusal`). 문구는 `docs/design.md` 2.6의 표다.

| `reason` | 언제 | 어느 함수 | 2.6의 문구 |
|---|---|---|---|
| `past_week` | 과거 주를 바꾸려 함 (N1) | 전부 | 지난 주는 보기 전용이라 바꿀 수 없습니다. |
| `confirmed_week` | 확정된 주를 새로 짜려 함 (Q6) | 새로 짜기 | 확정한 주는 새로 짤 수 없습니다. |
| `lunch_recipes_too_few`, `dinner_recipes_too_few`, `not_enough_recipes` | 레시피가 모자라 짤 수 없음 (8장) | 새로 짜기 | 점심(저녁) 레시피가 2개 이상…, 레시피가 모자라… |
| `not_a_candidate` | 고른 레시피가 지금 식단에서는 후보가 아님 | 교체 | 이 메뉴로는 바꿀 수 없습니다. 식단이 달라졌습니다. … |
| `no_recipe_fits` | 규칙 2·3을 지키는 레시피가 하나도 없음 | 해제 | 넣을 수 있는 메뉴가 없어 해제하지 못했습니다. … |
| `cheat_cell` | 치팅 칸을 바꾸려 함 | 교체, 표시, 해제 | 표에 없다 ("지금은 할 수 없는 동작입니다…") |
| `no_plan` | 그 주에 식단이 없음 | 확정, 교체, 표시, 해제 | 표에 없다 |
| `not_recipe_cell` | 외식·스킵 칸을 교체하려 함 (해제가 먼저다) | 교체 | 표에 없다 |
| `not_marked_out` | 외식·스킵이 아닌 칸을 해제하려 함 | 해제 | 표에 없다 |
| `invalid_input` | 날짜, 끼니, 레시피 id의 모양이 틀림 | 전부 | 표에 없다 |

"표에 없다"인 다섯은 화면이 막고 있어 보통 나오지 않는다. 다른 탭에서 상태가 바뀌었거나 누가 서버 액션을 직접 불렀을 때 나온다. 예상 못 한 오류(`"unexpected"`)는 6장대로 fe의 서버 액션이 만든다.

## 14. 끼니 변경 저장 (B-14)

`data/meal-change.ts`. 서버 전용이다. 세 함수 모두 입력은 객체 하나이고, 주는 날짜에서 구한다 (`weekStart`를 따로 넘기지 않는다).

공통:

- 함수 하나가 트랜잭션 하나다. 전부 저장되거나 전부 저장되지 않는다 (R7).
- 확정된 주에서도 되고 확정 상태는 그대로다 (Q6). 과거 주는 `past_week`로 거절한다. 이번 주 안의 지난 날은 바꿀 수 있다 (N1).
- 화면이 보낸 값을 믿지 않는다. 저장 직전에 지금 DB의 식단으로 다시 검사한다.
- 저장한 뒤 화면을 다시 그리면 `getWeekPlanView`가 바뀐 합계, 판정, 후보를 준다. 식단을 바꾸면 장보기도 달라지므로 장보기 경로도 갱신 대상이다.

### `saveMealSwap({ date, slot, recipeId })` (교체)

```ts
type SaveMealSwapResult =
  | { ok: true; snackChange: { from: MealRecipeView; to: MealRecipeView } | null }
  | { ok: false; reason: "invalid_input" | "past_week" | "no_plan" | "cheat_cell" | "not_recipe_cell" | "not_a_candidate" };
```

- `recipeId`는 그 칸의 `swapCandidates` 가운데 하나의 `recipe.id`다. 지금 식단에서 후보가 아니면 `not_a_candidate`다.
- 간식이 함께 바뀌는 후보면 간식 칸도 같이 저장되고, `snackChange`에 무엇에서 무엇으로 바뀌었는지가 온다 (2.6의 "점심을 바꾸면서 간식도 바뀌었습니다: A → B"). 아니면 `null`이다.
- 기준 벗어남인 날의 후보(`staysMissed: true`)도 같은 함수로 저장한다. 따로 알릴 값은 없다 (2.6: 고르기 전에 줄에서 이미 알렸다).

```ts
await saveMealSwap({ date: "2026-12-01", slot: "lunch", recipeId: 6 });
// { ok: true, snackChange: {
//     from: { id: 19, name: "셰이크 1스쿱 + 삶은 계란", kcal: 190, proteinG: 31 },
//     to:   { id: 16, name: "셰이크 2스쿱 + 바나나",   kcal: 340, proteinG: 50 } } }

await saveMealSwap({ date: "2026-12-01", slot: "lunch", recipeId: 3 });
// { ok: false, reason: "not_a_candidate" }
```

### `saveMealOut({ date, slot, kind })` (외식·스킵 표시)

```ts
type SaveMealOutResult =
  | { ok: true }
  | { ok: false; reason: "invalid_input" | "past_week" | "no_plan" | "cheat_cell" };
```

- `kind`는 `"eat_out"` 또는 `"skip"`이다. 그 칸만 비우고 다른 20칸은 그대로다. 그 날은 판정 제외가 된다.
- 이미 외식·스킵인 칸에 부르면 넘긴 `kind`로 저장된다 (같은 값이면 달라지는 것이 없다).

### `releaseMealOut({ date, slot })` (외식·스킵 해제)

```ts
type ReleaseMealOutResult =
  | { ok: true;
      recipe: MealRecipeView;                                        // 자동으로 들어간 레시피
      snackChange: { from: MealRecipeView; to: MealRecipeView } | null;
      verdict: DayVerdict }                                          // 넣은 뒤 그 날의 합계와 판정
  | { ok: false; reason: "invalid_input" | "past_week" | "no_plan" | "cheat_cell" | "not_marked_out" | "no_recipe_fits" };
```

- 들어가는 레시피는 10장의 `chooseRefill`이 고른다: 규칙 2·3을 지키는 것 가운데 넣은 뒤 그 날이 기준에 가장 가까운 것 (Q8, Q5 변경, N11).
- 하루 기준을 맞추는 레시피가 없어도 거절하지 않는다. 그때 `verdict.status`가 `"missed"`다. 화면은 `verdict.status`로 2.6의 알림을 고른다: `"missed"`면 "메뉴를 다시 넣었습니다: {이름}. 이 날은 하루 기준을 맞추지 못했습니다.", 아니면 "메뉴를 다시 넣었습니다: {이름}".
- 거절(`no_recipe_fits`)은 규칙 2·3을 지키는 레시피가 하나도 없을 때뿐이다. 칸은 외식·스킵 그대로다.
- **해제할 때도 간식이 함께 바뀔 수 있다** (be가 정한 것). 지금 간식으로는 기준이 안 맞고 간식을 바꾸면 맞는 경우다. 외식·스킵이 있던 날은 판정 제외라서 그 날의 간식이 기준과 상관없이 들어가 있을 수 있기 때문에, 간식을 바꾸지 못하게 하면 기준을 맞출 수 있는 날을 못 맞추게 된다. 간식을 바꾸지 않아도 되는 레시피가 있으면 그쪽을 먼저 고른다. 바뀌었으면 `snackChange`에 온다. `docs/design.md` 2.6에는 해제 때 간식이 바뀐 경우의 문구가 없다 (designer에게 넘김. 그때까지는 교체의 간식 알림과 같은 자리에 같은 모양으로 보이면 된다).

```ts
await saveMealOut({ date: "2026-12-02", slot: "dinner", kind: "eat_out" });   // { ok: true }

await releaseMealOut({ date: "2026-12-02", slot: "dinner" });
// { ok: true,
//   recipe: { id: 9, name: "연어 구이 + 밥", kcal: 675, proteinG: 55 },
//   snackChange: null,
//   verdict: { kcal: 1715, proteinG: 150, status: "met", reasons: [] } }

// 기준 단백질 200 g일 때
// { ok: true, recipe: { id: 15, name: "소고기 등심 + 밥", kcal: 755, proteinG: 65 }, snackChange: null,
//   verdict: { kcal: 1795, proteinG: 160, status: "missed", reasons: ["protein_low"] } }
```

## 15. E2E 준비물 (B-21)

E2E 테스트가 쓰는 것이다. 앱 코드는 쓰지 않는다. 사람이 읽을 설명은 README의 "E2E 테스트 서버와 잠금"에 있다.

> **B2-24 이후**: v1 웹 Playwright 테스트(`e2e/f*.e2e.ts`, 루트 `playwright.config.ts`)는 웹 화면과 함께 걷어냈다(F2-30). 아래의 DB·오늘 고정·준비 함수는 그대로이고, 지금은 쿠팡 확장 E2E(`extension/playwright.config.ts`)와 앱 Maestro(`e2e/app-prepare/`)가 쓴다. 아래 `playwright.config.ts` 예시는 v1 웹 설정의 이력이며, 확장 설정이 같은 모양이다. 테스트 도중 날짜를 바꾸는 쿠키 `e2e-today`는 없어졌고, 앱용 API의 머리글 `X-E2E-Today`만 있다 (`docs/api-v2.md` 7.2).

### E2E가 쓰는 DB

E2E용 DB는 **이 PC 안에서 도는 내장형 Postgres**(PGlite)다 (T10, 심바 결정 2026-11-29). Supabase에 접속하지 않는다. `pnpm e2e:db`가 `127.0.0.1:54329`에서 Postgres 서버처럼 접속을 받고, 앱은 평소와 같은 코드(`pg`, Drizzle)로 붙는다. 뜰 때마다 빈 DB에 마이그레이션과 시드를 넣고 시작하며, 끄면 데이터가 사라진다. 계정도 `.env.local`의 값도 필요 없다.

| 환경 변수 | 어디에 두나 | 뜻 |
|---|---|---|
| `DATABASE_URL`, `DATABASE_URL_SESSION` | `playwright.config.ts`의 `webServer.env` (`readE2eServerEnv()`가 준다) | 테스트 때 띄우는 앱이 E2E용 로컬 DB에 붙게 한다 |
| `E2E_TODAY` | `playwright.config.ts`의 `webServer.env` | 서버의 오늘을 고정하는 날짜 (`YYYY-MM-DD`) |

### `playwright.config.ts`에 붙이는 법 (fe가 한다)

`webServer`를 배열로 바꿔 DB 서버를 앞에, 앱 서버를 뒤에 둔다.

```ts
import { LOCAL_E2E_PORT } from "./db/e2e/local-target.ts";
import { readE2eServerEnv } from "./db/e2e/server-env.ts";

export default defineConfig({
  // ...
  webServer: [
    {
      // 1. E2E용 로컬 DB. 포트가 열리면 마이그레이션과 시드까지 끝난 것이다.
      command: "pnpm e2e:db",
      port: LOCAL_E2E_PORT,          // 54329
      reuseExistingServer: false,
    },
    {
      // 2. 앱. 지금 있는 설정에 env만 더한다.
      command: `pnpm build && pnpm start --port ${PORT}`,
      url: BASE_URL,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        ...readE2eServerEnv(),       // DATABASE_URL, DATABASE_URL_SESSION을 E2E용 로컬 DB의 주소로 바꾼다
        E2E_TODAY: "2026-12-06",     // 서버의 오늘
      },
    },
  ],
});
```

- **`...readE2eServerEnv()`를 빼면 안 된다.** 빼면 `next start`가 `.env.local`의 개발용 주소를 읽어 테스트가 개발용 DB(Supabase)에 식단을 쓴다.
- `readE2eServerEnv()`는 고정된 값을 돌려줄 뿐이라 실패하지 않는다. DB를 쓰지 않는 F-01 테스트도 이 설정 그대로 돈다.
- `reuseExistingServer: false`라서 54329번 포트에 무엇이 이미 떠 있으면(따로 띄워 둔 `pnpm e2e:db` 포함) `pnpm e2e`가 시작되지 않는다. 끄고 다시 돌린다.
- 앱은 이 주소에만 TLS 없이 접속한다 (`db/tls.ts`). 주소가 글자 그대로 `127.0.0.1:54329`일 때만이고 Vercel에서는 걸리지 않는다. fe가 신경 쓸 것은 없다.
- 위 구성(`webServer` 배열, `port`로 기다리기, `.ts` 확장자를 붙인 import)으로 임시 Playwright 테스트를 돌려 앱 서버가 이 DB에 읽고 쓰는 것을 확인했다 (2026-11-29).

### 오늘 고정: 서버와 브라우저를 같은 날짜로 (B-21 1~3번)

| 어디 | 방법 |
|---|---|
| 서버 | `webServer.env`의 `E2E_TODAY`. `getToday()`와 `getWeekPlanView().today`, 과거 주 판단이 전부 이 날짜를 쓴다. 주지 않으면 실제 한국 날짜다 |
| 앱용 API(v2), 테스트 도중에 바꿀 때 | 머리글 `X-E2E-Today` (`FIXED_TODAY_HEADER`). `E2E_TODAY`가 켜져 있을 때만 읽고(Vercel에서는 안 읽음), 그 요청에만 환경 변수의 날짜 대신 쓰인다. 날짜 모양이 아니면 무시한다. `data/today.ts`의 `getTodayForApi(request)`가 읽는다. `docs/api-v2.md` 7.2. (v1 웹 화면이 쓰던 쿠키 `e2e-today`는 B2-24에서 없앴다) |
| 브라우저 | Playwright의 시계 고정. `todayInKorea(new Date())`가 같은 날짜를 내게 한다 |

```ts
// 서버는 E2E_TODAY(예: 2026-12-02)로 띄우고, 브라우저 시계를 같은 날짜로 맞춘다
await page.clock.setFixedTime(new Date("2026-12-02T12:00:00+09:00"));   // 한국 시간 정오
```

- 브라우저 시각은 자정 근처를 피해 한국 시간 정오로 둔다.
- 환경 변수와 머리글의 이름은 `data/fixed-today.ts`의 `FIXED_TODAY_ENV`, `FIXED_TODAY_HEADER`다. 이 파일은 `server-only`가 아니라서 테스트 파일에서 가져다 쓸 수 있다.
- **Vercel에서 도는 배포본은 `E2E_TODAY`도 머리글도 읽지 않는다.** Vercel이 넣어 주는 `VERCEL`, `VERCEL_ENV`, `VERCEL_URL` 가운데 하나라도 있으면 실제 날짜를 쓴다.
- `E2E_TODAY`의 값이 날짜 모양이 아니면 오늘을 구하는 순간 오류가 난다. 고정한 줄 알고 실제 날짜로 테스트가 도는 일을 막으려는 것이다.

### 시작 상태 만들기 (B-21 4·7번)

be가 준비 함수를 준다 (`db/e2e/prepare.ts`). 화면 조작으로 만들지 않는 이유: "새로 짜기"는 난수라 어떤 메뉴가 나올지 정해져 있지 않아서, 특정 메뉴와 합계를 확인하는 조건(F-02 2번 등)을 화면 조작으로는 만들 수 없다. 새로 짜기, 확정, 교체처럼 그 동작 자체를 확인하는 테스트는 화면 조작으로 한다.

| 함수 | 하는 일 |
|---|---|
| `resetE2eDatabase()` | 모든 테이블을 비우고 시드를 다시 넣는다. 재료 23개, 레시피 19개, 설정 기본값, 식단 0개. 레시피 id는 시드 순서대로 1~19로 돌아간다. 0.1초 안쪽이라 테스트마다 불러도 된다. 명령으로는 `pnpm e2e:db:reset`이다 |
| `insertE2eWeekPlan(spec)` | 메뉴 이름으로 적은 한 주를 넣는다. 규칙 검사를 하지 않고 적은 그대로 넣는다. 같은 주에 식단이 있으면 바꿔 넣는다 |
| `updateE2eSettings(patch)` | 설정의 일부 항목만 바꾼다 (예: 기준 단백질 200 g). 적지 않은 항목은 지금 값 그대로다. 바뀐 뒤의 설정 전체(`Settings`)를 돌려준다. 설정 화면에서 저장할 수 없는 값(7장의 범위 밖 등)이면 아무것도 바꾸지 않고 예외를 던진다 |

```ts
import { insertE2eWeekPlan, resetE2eDatabase } from "../db/e2e/prepare.ts";

test.beforeEach(async () => {
  await resetE2eDatabase();
});

test("F-02 2번: ...", async ({ page }) => {
  // 확정된 주, 수요일 저녁이 외식인 주
  await insertE2eWeekPlan({
    weekStart: "2026-11-30",
    status: "confirmed",          // 생략하면 "draft"
    days: {                       // 요일마다 [점심, 간식, 저녁]. 메뉴 이름 또는 "cheat" | "eat_out" | "skip"
      mon: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "돼지 목살 구이 + 밥"],
      tue: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "닭가슴살 스테이크 + 밥"],
      wed: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "eat_out"],
      thu: ["차돌박이 숙주볶음 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
      fri: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "소고기 등심 + 밥"],
      sat: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
      sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
    },
  });
  // ...
});
```

- 두 함수 모두 E2E용 로컬 DB(`127.0.0.1:54329`)에만 접속한다. 주소가 코드에 고정돼 있고 환경 변수를 읽지 않아서 Supabase의 DB에는 닿지 않는다. 접속한 뒤 DB 안의 "E2E 테스트용" 표시도 확인한다. 로컬 DB가 떠 있지 않으면 무엇을 해야 하는지 적힌 예외를 던진다.
- 설정을 바꾼 상태는 `updateE2eSettings`로 만든다. `resetE2eDatabase()`가 설정을 기본값(1,800 kcal / 165 g, 일요일 점심 치팅)으로 되돌리므로, 바꾼 설정은 그 테스트 안에서만 남는다. 설정 화면 자체(저장, 오류 문구)를 확인하는 테스트는 화면 조작으로 한다.

```ts
import { insertE2eWeekPlan, resetE2eDatabase, updateE2eSettings } from "../db/e2e/prepare.ts";

test("기준 단백질 200 g일 때 해제하면 기준 벗어남 알림", async ({ page }) => {
  await updateE2eSettings({ dailyProteinG: 200 });                   // 나머지 세 항목은 기본값 그대로
  // await updateE2eSettings({ dailyKcal: 2000, cheatWeekday: "sat", cheatSlot: "dinner" });   // 여러 항목도 된다
  await insertE2eWeekPlan({ /* ... */ });
  // ...
});
```

- 식단보다 먼저 바꾸든 나중에 바꾸든 저장된 식단은 그대로다 (Q11). 치팅 칸은 `insertE2eWeekPlan`에 적은 대로 들어가므로, 치팅 요일을 바꿨으면 식단의 `"cheat"` 자리도 맞춰 적는다.
- 로컬 DB 하나(포트 하나)를 함께 쓰므로 E2E는 한 번에 하나씩 돌린다 (`workers: 1`). 터미널 두 개에서 `pnpm e2e`를 동시에 돌릴 수 없다.
- 테스트를 하나씩 손으로 돌려 볼 때: 한 터미널에 `pnpm e2e:db`를 띄워 두면 `pnpm e2e:db:reset`으로 초기화할 수 있다. 그 상태에서 `pnpm e2e`를 돌리려면 먼저 끈다.

## 16. 장보기 합산 (B-15)

`domain/shopping-list.ts`. 순수 함수라 DB에 접속하지 않는다. **화면이 직접 부를 일은 없다.** 장보기 읽기 `getShoppingListViewForApp`(17장)이 DB에서 입력을 모아 이 함수를 부르고, 구매량·쿠팡 링크·합산 내역·"집에 있음" 체크를 붙여 화면에 준다. 화면이 받는 품목의 모양은 17장의 `ShoppingItemView`다. 이 장의 `ShoppingItem`은 그 뼈대다.

### `buildShoppingList(input)`

| 입력 | 타입 | 뜻 |
|---|---|---|
| `saved` | `{ status: PlanStatus; plan: WeekPlan } \| null` | 그 주에 저장된 식단. 없으면 `null` |
| `ingredients` | `ShoppingIngredient[]` | 재료 전부 (`id`, `name`, `category`, `unit`, `isStaple`). 이 순서가 묶음 안 품목의 순서가 된다 |
| `recipeIngredients` | `RecipeIngredientAmount[]` | 레시피별 재료와 분량 (`recipeId`, `ingredientId`, `amount`). DB의 `recipe_ingredients` 그대로 |

```ts
// domain/shopping-list.ts
type ShoppingItem = {
  ingredientId: number;
  name: string;
  category: IngredientCategory;            // "protein" | "carb" | "veg_seasoning"
} & (
  | { kind: "quantity"; unit: IngredientUnit; neededAmount: number }   // 일반 품목. 필요량 = 분량 합계
  | { kind: "stock_check" }                                            // 상시 재고 품목. 수량 없이 "재고 확인"
);
type ShoppingCategoryGroup = { category: IngredientCategory; items: readonly ShoppingItem[] };
type ShoppingList = { weekStart: string; categories: readonly ShoppingCategoryGroup[] };
type BuildShoppingListResult =
  | { ok: true; list: ShoppingList }
  | { ok: false; reason: "no_confirmed_plan" };   // 식단이 없거나 초안뿐 (B-15 9번)
```

**합산 규칙**

- 레시피 칸의 재료만 더한다. 치팅·외식·스킵 칸은 아무것도 더하지 않는다 (규칙 7, B-15 7·8번). 외식으로 표시하면 그 끼니의 재료가 바로 빠진다.
- `neededAmount`는 재료의 단위로 센 합계다. 구매 단위로 올리기 **전** 값이다 (두부 1.5모, 계란 13개). 올린 값(구매량)은 17장의 `purchase`다. 소수 둘째 자리까지다.
- 양파는 1끼당 1개, 마늘(통마늘)은 1끼당 10쪽이다. 다진마늘은 마늘과 다른 재료이고 상시 재고다 (Q9).
- **상시 재고 품목**(`isStaple`이 참)은 쓰였는지와 관계없이 항상 `"stock_check"`로 들어 있다. 식단에 쓰인 양이 있어도 수량을 주지 않는다. 설정에서 양파를 상시 재고로 바꾸면 양파도 `"stock_check"`이고, 단백질 파우더를 해제하면 스쿱 수 합계(`"quantity"`)가 된다 (B-15 6번, B-23).
- **일반 품목**은 식단에 쓰인 것만 들어 있다. 양파가 든 메뉴가 없으면 양파 품목이 없다.

**순서**

- `categories`는 항상 3개이고 순서는 단백질 → 탄수화물 → 채소·양념(`INGREDIENT_CATEGORIES`)이다. 품목이 없는 묶음도 빈 `items`로 들어 있다. 묶음을 숨길지는 화면이 정한다 (`docs/design.md` 3.2의 5번).
- 묶음 안에서는 일반 품목이 먼저, 그 뒤에 상시 재고 품목이 온다. 각각의 순서는 재료 순서(시드 순서)다. `docs/design.md` 3.2의 "일반 품목이 먼저(be가 준 순서)"가 이 순서다.

**오류 (넘긴 쪽의 실수라 예외를 던진다)**: 식단에 든 재료가 `ingredients`에 없을 때, 상시 재고가 아닌 재료의 분량이 `null`일 때. DB 제약과 레시피 저장 검증이 막는 경우다.

```ts
const result = buildShoppingList({
  saved: { status: "confirmed", plan },   // 월 점심 제육볶음, 화 점심 돼지 목살 구이, 수 점심 두부 김치찌개, …
  ingredients,
  recipeIngredients,
});
// result.list.categories[0]   (id 값은 예다. 실제 DB의 id에 뜻을 두지 않는다)
// {
//   category: "protein",
//   items: [
//     { ingredientId: 3, name: "목살", category: "protein", kind: "quantity", unit: "g", neededAmount: 510 },
//     …,
//     { ingredientId: 12, name: "단백질 파우더", category: "protein", kind: "stock_check" },
//   ],
// }

buildShoppingList({ saved: { status: "draft", plan }, ingredients, recipeIngredients });
// { ok: false, reason: "no_confirmed_plan" }
```

## 17. 장보기 화면: 목록 불러오기 (B-16)

이 장에서 절 번호만 적은 것(3.3, 3.6 등)은 `docs/design.md`의 절이다.

장보기 목록을 주는 함수는 `getShoppingListViewForApp` 하나다 (`data/shopping-list.ts`, 서버 전용). 앱용 API `GET /api/weeks/{weekStart}/shopping-list`(`docs/api-v2.md` 5.1)와 쿠팡 확장이 이 결과를 그대로 받는다. v1 웹 화면이 부르던 `getShoppingListView`(검색어에 무게가 없던 것)는 B2-24에서 웹 화면과 함께 없앴다. 아래의 서버 컴포넌트·`<Suspense>`·서버 액션·`revalidatePath` 이야기는 v1 웹의 이력이다. 타입은 `domain/shopping-list-view.ts`, `domain/purchase.ts`, `domain/shopping-breakdown.ts`에 있어 클라이언트 컴포넌트가 가져다 쓸 수 있다. 16장의 합산에 구매량, 쿠팡 링크, 합산 내역, 저장된 "집에 있음" 체크, 과거 주 여부를 붙여 한 번에 준다. 화면은 이 값을 다시 계산하지 않는다.

### `getShoppingListViewForApp(weekStart)`

| | |
|---|---|
| 입력 | `weekStart`: 그 주의 월요일 (`resolveWeekToShow`의 결과. 식단 화면과 같은 주). 월요일 날짜가 아니면 예외를 던진다 |
| 출력 | `Promise<ShoppingListView>` |
| 실패 | DB 오류면 예외를 던진다 (오류 화면, 3.6의 "오류"). 확정된 식단이 없는 주는 실패가 아니라 `list: null`이다 |

```ts
type ShoppingListView = {
  weekStart: string;            // 그 주의 월요일
  today: string;                // 서버가 구한 오늘 (한국 날짜)
  period: WeekPeriod;           // "past" | "current" | "future". "past"면 보기 전용이다 (3.7, L4)
  weeksFromToday: number;       // 이번 주 0, 다음 주 1, 지난주 -1 (주 라벨)
  list: null | {                // 확정된 식단이 없으면(식단이 없거나 초안뿐) null. 3.6의 "확정된 식단 없음"
    categories: readonly ShoppingCategoryView[];   // 항상 3개: 단백질, 탄수화물, 채소·양념 순서
  };
};

type ShoppingCategoryView = { category: IngredientCategory; items: readonly ShoppingItemView[] };

type ShoppingItemView = {
  ingredientId: number;         // "집에 있음" 체크를 저장할 때(B-17) 돌려보낼 값
  name: string;
  category: IngredientCategory;
  coupangUrl: string;           // 쿠팡 검색 링크. 모든 품목에 있다
  usages: readonly ShoppingUsage[];   // 합산 내역. 0줄이면 펼칠 수 없다 (3.3)
  haveAtHome: boolean;          // 저장된 "집에 있음" 체크. 체크한 적이 없으면 false
} & (
  | { kind: "quantity"; unit: IngredientUnit; neededAmount: number; purchase: Purchase }   // 일반 품목
  | { kind: "stock_check"; unit: IngredientUnit | null }                                   // 상시 재고 ("재고 확인")
);

type Purchase = {
  amount: number;                         // 사는 양 (재료의 단위). 계란 10구 1판 + 15구 1판이면 25
  packs: readonly PackCount[] | null;     // 계란처럼 묶음 크기가 1보다 큰 재료만. 크기 오름차순
};
type PackCount = { size: number; count: number };   // 10구 2판 = { size: 10, count: 2 }

type ShoppingUsage = {
  date: string;
  weekday: Weekday;
  slot: Slot;
  recipeName: string;
  amount: number | null;        // 재료의 단위로 센 분량. 김치처럼 분량을 정하지 않는 품목은 null
};
```

**구매량 (`purchase`, B-16 1~5번)**

| 재료 | 규칙 | 예 |
|---|---|---|
| 계란 (10구·15구 판) | 판을 섞어 남는 개수가 가장 적은 조합, 같으면 판 수가 적은 조합. `packs`에 조합이 온다 | 8 → `[{10,1}]`, 12 → `[{15,1}]`, 18 → `[{10,2}]`, 21 → `[{10,1},{15,1}]`, 30 → `[{15,2}]` |
| 두부(모), 현미밥(개) | 정수로 올린다. `packs`는 `null` | 두부 1.5모 → `amount: 2` |
| 그 밖 (고기·생선 g, 숙주 봉, 바나나·사과·양파 개, 마늘 쪽) | 필요량 그대로. `packs`는 `null` | 양파 3개 → `amount: 3` |

- 어느 재료가 어떤 묶음인지는 DB의 `ingredients.pack_size`가 정한다. 화면은 재료 이름으로 분기하지 않고 `packs`가 있는지만 본다.
- 3.3의 필요량 줄(`필요 3.5모 → 4모 구매`)은 `neededAmount`와 `purchase.amount`가 다를 때 보인다. 계란은 `packs`가 있으면 `{size}구 {count}판`을 ` + `로 이어 쓴다 (`필요 21개 → 10구 1판 + 15구 1판 구매`). `packs`가 있으면 필요량과 같아도 첫 줄은 판으로 적는다 (`15구 1판`). 표기 규칙과 예시는 `docs/design.md` 3.3.
- 첫 줄의 살 양은 `packs`가 있으면 판 표기, 없으면 `purchase.amount` + `unit`이다 (1.11의 수량 표기).
- 상시 재고 품목(`stock_check`)에는 필요량도 구매량도 없다.

**쿠팡 링크 (`coupangUrl`, B-16 6번)**

- `https://www.coupang.com/np/search?q={검색어}`. 파라미터는 `q` 하나이고 검색어는 URL 인코딩돼 있다. 검색어는 재료마다 DB에 저장된 값이고, g 단위 일반 품목에는 판매 단계 무게가 붙는다 (목살 510 g → `돼지 목살 구이용 500g`, B2-25, `domain/coupang-weight.ts`).
- be는 링크 문자열만 준다. 새 탭으로 여는 것(`target="_blank"`)은 화면이 한다. `rel="noreferrer"`는 요구하지 않는다 (T8).
- 쿠팡에 요청을 보내는 코드는 없다 (B-16 8번, 테스트가 검사한다).

**합산 내역 (`usages`, B-16 7·9번)**

- 한 줄에 한 끼다. 날짜순, 같은 날은 점심·간식·저녁 순서다. 치팅·외식·스킵 칸은 줄이 없다.
- 3.3의 한 줄 `월 저녁 · 돼지 목살 구이 + 밥 · 200 g`은 `weekday`, `slot`, `recipeName`, `amount` + 품목의 `unit`으로 만든다. `amount`가 `null`이면 분량을 빼고 `월 점심 · 제육볶음 + 밥`으로 적는다.
- 일반 품목은 줄의 `amount`를 더하면 `neededAmount`다.
- 상시 재고 품목도 식단에 쓰였으면 줄이 있다 (단백질 파우더는 `2` + `unit` `"스쿱"`). 쓰이지 않았으면 빈 배열이고 펼칠 수 없다.

**"집에 있음" 체크 (`haveAtHome`)**

- 체크한 품목도 원래 카테고리의 원래 자리에 들어 있다. 3.2의 "집에 있음 {N}" 묶음과 개수 줄(`살 것 · 재고 확인 · 집에 있음`)은 화면이 `haveAtHome`과 `kind`로 나눠 센다. 체크 직후 서버를 기다리지 않고 옮겨 보이는 것(3.5)도 화면의 일이다.
- 체크는 주마다 따로다. 체크한 재료가 외식 표시 등으로 식단에서 사라지면 그 품목은 목록에 없다 (오류가 아니다).
- 체크를 저장하는 함수는 아래 `saveShoppingCheck`다. 이 함수는 저장된 값을 읽기만 한다.

**과거 주 (`period: "past"`, L4)**

- 목록과 그 주에 저장해 둔 체크가 그대로 온다. 화면은 체크박스를 누를 수 없게 하고 3.7의 문구를 보인다. 합산 내역 펼치기와 쿠팡 링크는 그대로 된다.
- 확정된 식단이 없는 과거 주도 `list: null`이다. 본문 문구만 3.7대로 바꾼다.

**캐시와 다시 그리기 (Next.js 16, Cache Components)**

- 이 함수는 부를 때마다 DB를 읽는다. `'use cache'`를 붙이지 않는다 (`docs/stack.md` T3: v1은 캐시 지정을 쓰지 않는다). (v1 웹에서는 서버 컴포넌트에서 `await getShoppingListView(weekStart)`로 불렀다.)
- 안에서 `getToday()`(요청마다 계산, `io()`)를 부르므로 이 값을 읽는 컴포넌트는 `<Suspense>` 안에 둔다. 식단 화면의 `getWeekPlanView`와 같다. 3.6의 "로딩" 뼈대가 그 `fallback`이다.
- 장보기 목록이 달라지는 쓰기와 그때 다시 그릴 경로:
  - 식단 쓰기 다섯 가지(13·14장): 이미 `app/(plan)/actions.ts`가 `/shopping`을 `revalidatePath`한다. 그대로 두면 된다.
  - "집에 있음" 체크 저장(B-17): `/shopping`만 다시 그린다 (아래 `saveShoppingCheck`의 "서버 액션" 참고).
  - 재료의 쿠팡 검색어 수정, 레시피 추가·수정·비활성화(B-18, 18장의 "서버 액션"), 상시 재고 추가·해제(B-23): 장보기 목록이 달라진다. 그 서버 액션도 `/shopping`을 갱신 대상에 넣는다.
- 쿠팡에서 돌아와 페이지가 다시 로드되면 이 함수가 다시 불린다. 체크 상태는 DB에서, "열어봄"은 브라우저 저장소에서 오므로(3.4) 둘 다 남는다.

```ts
const view = await getShoppingListViewForApp("2026-11-30");   // 오늘이 2026-12-02, 그 주가 확정됨
// {
//   weekStart: "2026-11-30", today: "2026-12-02", period: "current", weeksFromToday: 0,
//   list: { categories: [
//     { category: "protein", items: [
//       { ingredientId: 3, name: "목살", category: "protein", kind: "quantity", unit: "g",
//         neededAmount: 510, purchase: { amount: 510, packs: null },
//         coupangUrl: "https://www.coupang.com/np/search?q=%EB%8F%BC%EC%A7%80%20%EB%AA%A9%EC%82%B4%20%EA%B5%AC%EC%9D%B4%EC%9A%A9%20500g",
//         usages: [
//           { date: "2026-11-30", weekday: "mon", slot: "lunch", recipeName: "제육볶음 + 밥", amount: 180 },
//           { date: "2026-12-01", weekday: "tue", slot: "lunch", recipeName: "돼지 목살 구이 + 밥", amount: 200 },
//           { date: "2026-12-02", weekday: "wed", slot: "lunch", recipeName: "두부 김치찌개 + 밥", amount: 130 },
//         ],
//         haveAtHome: true },
//       { ingredientId: 10, name: "계란", kind: "quantity", unit: "개",
//         neededAmount: 21, purchase: { amount: 25, packs: [{ size: 10, count: 1 }, { size: 15, count: 1 }] }, ... },
//       { ingredientId: 11, name: "두부", kind: "quantity", unit: "모",
//         neededAmount: 3.5, purchase: { amount: 4, packs: null }, ... },
//       …,
//       { ingredientId: 12, name: "단백질 파우더", kind: "stock_check", unit: "스쿱",
//         usages: [{ date: "2026-11-30", weekday: "mon", slot: "snack", recipeName: "셰이크 2스쿱 + 바나나", amount: 2 }, …],
//         haveAtHome: false, ... },
//     ] },
//     { category: "carb", items: [...] },
//     { category: "veg_seasoning", items: [
//       …,
//       { ingredientId: 16, name: "김치", kind: "stock_check", unit: null,
//         usages: [{ date: "2026-11-30", weekday: "mon", slot: "lunch", recipeName: "제육볶음 + 밥", amount: null }, …], ... },
//       { ingredientId: 22, name: "올리브유", kind: "stock_check", unit: null, usages: [], ... },
//     ] },
//   ] },
// }
// (id 값은 예다. 실제 DB의 id에 뜻을 두지 않는다)

await getShoppingListViewForApp("2026-12-07");   // 다음 주가 초안뿐이거나 식단이 없음
// { weekStart: "2026-12-07", today: "2026-12-02", period: "future", weeksFromToday: 1, list: null }
```

### `saveShoppingCheck({ weekStart, ingredientId, haveAtHome })` ("집에 있음" 체크 저장, B-17)

`data/shopping-list.ts`, 서버 전용. 체크(`haveAtHome: true`)와 해제(`false`)를 같은 함수로 저장한다. 결과 타입은 `domain/shopping-check.ts`에 있다.

| | |
|---|---|
| 입력 | 객체 하나. `weekStart`: `getShoppingListViewForApp`이 준 `view.weekStart` 그대로. `ingredientId`: 그 품목의 `ingredientId` 그대로. `haveAtHome`: 저장할 상태 (체크하면 `true`, 해제하면 `false`. "뒤집기"가 아니라 바뀐 뒤의 값을 보낸다) |
| 출력 | `Promise<SaveShoppingCheckResult>` |
| 실패 | 규칙에 따른 거절은 값(`{ ok: false, reason }`), DB 오류는 예외 (6장) |

```ts
type SaveShoppingCheckInput = { weekStart: string; ingredientId: number; haveAtHome: boolean };

type SaveShoppingCheckResult =
  | { ok: true }
  | { ok: false; reason: "invalid_input" | "past_week" | "no_confirmed_plan" | "unknown_ingredient" };
```

| `reason` | 언제 | 화면 (`docs/design.md`) |
|---|---|---|
| `past_week` | 과거 주의 체크·해제 (L4, B-17 6번). 저장돼 있던 체크는 그대로다 | 3.7의 "체크가 규칙에 따라 거절됐을 때": 품목을 원래 자리와 상태로 되돌리고 카드 안에 **지난 주의 목록은 보기 전용이라 바꿀 수 없습니다.** |
| `no_confirmed_plan` | 그 주에 확정된 식단이 없음 (식단이 없거나 초안뿐. 목록이 `list: null`인 경우) | 표에 없다. 화면이 막고 있어 보통 나오지 않는다 |
| `unknown_ingredient` | 그런 재료가 없음 | 표에 없다 |
| `invalid_input` | 주가 월요일 날짜가 아님, 재료 id가 양의 정수가 아님, `haveAtHome`이 참/거짓이 아님 | 표에 없다 |

- "표에 없다"인 셋은 다른 탭에서 상태가 바뀌었거나 누가 서버 액션을 직접 불렀을 때만 나온다. 식단 쓰기와 같이 "지금은 할 수 없는 동작입니다…"로 보이면 된다 (13장 표 아래 문단과 같다). 품목은 3.5처럼 원래 자리와 상태로 돌아간다.
- 과거 주 판단은 서버의 오늘로 한다 (`getToday()`, E2E에서는 `E2E_TODAY`·`e2e-today` 쿠키). 이번 주 안의 지난 날이 있어도 이번 주는 저장된다. 미래 주도 확정돼 있으면 저장된다.
- 체크는 주(식단)마다 따로다. 다른 주의 같은 재료에는 영향이 없다 (B-17 3번).
- 상시 재고 품목(`kind: "stock_check"`)도 같은 방식으로 저장한다 (B-17 4번).
- 그 주의 목록에 지금 없는 재료(외식 표시로 빠진 재료)여도 재료가 있으면 저장되고 `ok`다. 목록에는 식단에 있는 품목만 나오므로 보이지 않고, 그 재료가 다시 식단에 들어오면 체크된 채로 보인다. 체크해 둔 재료가 식단에서 빠져도 오류가 나지 않는다 (B-17 5번).
- 같은 값으로 다시 불러도 `ok`이고 달라지는 것은 없다. 빠르게 여러 번 눌러 요청이 겹쳐도 마지막에 도착한 값이 남는다. 화면은 마지막으로 보낸 값을 기준으로 보이면 된다.

**서버 액션 (fe가 F-07에서 만든다)**

13·14장의 식단 쓰기와 같은 모양으로 얇게 둔다: `saveShoppingCheck` 하나를 부르고, 장보기 화면을 다시 그리게 하고, 결과를 돌려준다.

```ts
"use server";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { saveShoppingCheck } from "@/data/shopping-list";
import type { SaveShoppingCheckInput, SaveShoppingCheckResult } from "@/domain/shopping-check";
import type { UnexpectedFailure } from "@/domain/write-result";

export async function saveShoppingCheckAction(
  input: SaveShoppingCheckInput,
): Promise<SaveShoppingCheckResult | UnexpectedFailure> {
  try {
    const result = await saveShoppingCheck(input);
    if (result.ok) revalidatePath("/shopping");   // 저장 성공일 때만 다시 그린다
    return result;
  } catch (error) {
    unstable_rethrow(error);                     // Next.js의 내부 신호는 삼키지 않는다 (docs/stack.md 12.2의 2번)
    console.error("[장보기] 집에 있음 체크를 저장하지 못했습니다", error);   // 12.2의 1번
    return { ok: false, reason: "unexpected" };
  }
}
```

- **`revalidatePath` 대상은 `/shopping` 하나다.** 체크는 식단 화면(`/`)에 보이지 않으므로 식단 화면은 갱신하지 않는다. 주는 주소의 값이라 경로 하나로 모든 주가 갱신된다.
- **다시 그리는 것은 저장 성공(`ok: true`)일 때만이다.** 거절(`past_week` 등)은 DB를 바꾸지 않으므로 다시 그릴 것이 없다. 거절 때 다시 그리면, 날짜가 바뀐 뒤 누른 경우 화면이 오늘의 주로 넘어가 카드 안 거절 문구를 보일 자리가 사라진다 (F-07 E2E로 재현됨). `unexpected`도 다시 그리지 않는다.
- **저장 실패 (V5)**: 예상 못 한 오류면 서버 액션이 `{ ok: false, reason: "unexpected" }`를 돌려준다. 화면은 오류 화면으로 바뀌지 않고, 3.5대로 품목을 원래 자리와 상태로 되돌린 뒤 그 카드 안에 1.9의 저장 실패 문구를 보인다. 규칙에 따른 거절(`past_week` 등)도 같은 자리에 보인다 (문구만 다르다).
- 체크 직후 품목을 먼저 옮겨 보이는 것(3.5)은 화면의 일이다. 서버는 `ok: true` 뒤에 바뀐 목록을 다시 주지 않는다. 다시 그린 화면이 장보기 읽기 함수로 저장된 상태를 받는다.

**연속 저장의 순서**: 같은 품목을 빠르게 여러 번 바꿔도 보통은 마지막에 누른 값이 DB에 남는다. Next.js는 한 클라이언트의 서버 액션을 줄 세워 하나씩 보낸다. 앞 요청이 끝나야 다음 요청이 출발한다(`node_modules/next/dist/docs/01-app/02-guides/server-actions.md` 26–32줄). 이 줄 세우기는 기본 구현인 `client/app-call-server.js`의 `sequential-call-server`가 한다. `experimental.concurrentRouterQueue`를 켜지 않는 한 그대로다. 저장은 "바뀐 뒤의 값"으로 덮어쓰므로 도착 순서가 곧 결과다. 다만 아래 두 경우에는 앞 요청과 뒤 요청이 서버에서 겹쳐 앞의 값이 남을 수 있다.

- (a) 화면 이동이 끼어들 때: 저장 중에 다른 화면으로 가거나 뒤로·앞으로 가면, 진행 중이던 요청을 기다리지 않고 다음 요청이 출발한다.
- (b) 네트워크가 중간에 끊길 때: 클라이언트는 실패로 처리하고 다음 요청을 보내는데, 서버는 앞 요청을 아직 처리하고 있을 수 있다.

여러 탭·기기에서 동시에 바꾸는 경우는 클라이언트가 달라 줄 세우기 밖이며 v1 범위 밖이다. v1은 위 두 경우를 받아들인다. 다시 누르면 바로잡힌다 (`docs/decisions.md` 2026-11-29).

```ts
await saveShoppingCheck({ weekStart: "2026-11-30", ingredientId: 3, haveAtHome: true });    // { ok: true }
await saveShoppingCheck({ weekStart: "2026-11-30", ingredientId: 3, haveAtHome: false });   // { ok: true } (해제)

// 오늘이 2026-12-02. 지난주는 보기 전용
await saveShoppingCheck({ weekStart: "2026-11-23", ingredientId: 3, haveAtHome: false });
// { ok: false, reason: "past_week" }  (2026-11-23 주에 저장된 목살 체크는 그대로다)

// 다음 주가 초안뿐
await saveShoppingCheck({ weekStart: "2026-12-07", ingredientId: 3, haveAtHome: true });
// { ok: false, reason: "no_confirmed_plan" }
```

### 함께 쓰는 순수 함수

화면이 직접 부를 일은 없다. `getShoppingListViewForApp`이 쓴다.

| 함수 | 파일 | 하는 일 |
|---|---|---|
| `buildShoppingListView(input)` | `domain/shopping-list-view.ts` | 16장의 `buildShoppingList` 결과에 아래 셋과 체크 상태, 과거 주 여부를 붙인다 |
| `purchaseOf(neededAmount, packSizes)` | `domain/purchase.ts` | 필요량을 구매량으로 올린다 |
| `coupangSearchUrl(query, ingredientName)` | `domain/coupang-link.ts` | 쿠팡 검색 링크. 검색어가 비어 있으면 재료 이름으로 찾는다 (Q10) |
| `shoppingBreakdown(plan, recipes, recipeIngredients)` | `domain/shopping-breakdown.ts` | 재료별 합산 내역 |

## 18. 레시피 풀 (B-18)

이 장에서 절 번호만 적은 것(4.1, 4.4 등)은 `docs/design.md`의 절이다.

레시피 화면이 부르는 함수는 모두 `data/recipes.ts`에 있다 (서버 전용). 타입은 `domain/recipe-pool-view.ts`(읽기)와 `domain/recipe-input.ts`(쓰기의 입력·결과·오류 코드)에 있어 클라이언트 컴포넌트가 가져다 쓸 수 있다. 삭제 함수는 없다 (B-18 8번).

| 화면 | 함수 | 하는 일 |
|---|---|---|
| 목록 (4.1, F-08) | `getRecipeListView()` | 슬롯 묶음 3개와 묶음마다 활성 수·전체 수 |
| 추가 폼 (4.3, F-09) | `getRecipeFormIngredients()` | 재료 선택 칸의 재료 전부 |
| 수정 폼 (4.3, F-09) | `getRecipeEditView(recipeId)` | 레시피, 재료 줄, 재료 선택 칸을 한 번에. 없는 레시피면 `null` |
| 추가 저장 | `addRecipe(input)` | 레시피, 재료 연결, 새 재료, 고친 쿠팡 검색어를 한 번에 저장 |
| 수정 저장 | `updateRecipe(input)` | 위와 같다. 슬롯은 바꿀 수 없다 (L2) |
| 식단에 쓰기 카드 (4.5) | `setRecipeActive({ recipeId, isActive })` | 비활성화·다시 활성화만 저장 |

**레시피를 바꾸면 어디에 반영되나 (SPEC 3장 "레시피 수정·비활성화", S5)**

저장된 식단의 칸은 레시피의 id만 가리킨다. 그래서:

| 바꾼 것 | 저장된 식단 (초안·확정, 과거 주 포함) | 새로 짜기·교체 후보·외식 해제 | 장보기 (확정된 주) |
|---|---|---|---|
| 칼로리·단백질·이름 수정 | 칸은 그대로이고 **고친 값으로** 보이고 하루 합계·판정도 고친 값으로 계산된다 (B-18 3번) | 고친 값으로 고른다 | 해당 없음 |
| 재료·분량 수정 | 칸은 그대로 | 해당 없음 | **고친 재료와 분량으로** 합산된다 |
| 쿠팡 검색어 수정 | 해당 없음 | 해당 없음 | 그 재료를 쓰는 모든 품목의 링크가 바뀐다 (B-18 7번) |
| 비활성화 | 칸에 **그대로 남는다**. 화면에 비활성 표시는 없다 | **빠진다** (B-18 4번). 그 레시피로 교체하는 저장은 `not_a_candidate`로 거절된다 | 남은 칸의 재료는 그대로 합산된다 |
| 다시 활성화 | 그대로 | 다시 나온다 (B-18 5번) | 그대로 |

- 활성 레시피가 끼니마다 2개 미만이 되면 새로 짜기가 `lunch_recipes_too_few` / `dinner_recipes_too_few`로 거절된다 (8장). 비활성화 자체는 막지 않는다.

### `getRecipeListView()`

| | |
|---|---|
| 입력 | 없음 |
| 출력 | `Promise<RecipeListView>` |
| 실패 | DB 오류면 예외 (4.2의 "오류") |

```ts
type RecipeListView = {
  groups: readonly RecipeSlotGroup[];   // 항상 3개: lunch, dinner, snack 순서
};

type RecipeSlotGroup = {
  slot: Slot;
  activeCount: number;                  // 묶음 제목 줄의 `활성 7 / 전체 8`
  totalCount: number;
  recipes: readonly RecipeListItem[];   // 만든 순서. 활성 여부로 자리가 바뀌지 않는다. 0개일 수 있다 (4.2)
};

type RecipeListItem = {
  id: number;
  name: string;
  slot: Slot;
  mainProtein: MainProtein | null;      // 간식은 null (`340 kcal · 단백질 50 g`)
  kcal: number;
  proteinG: number;
  isActive: boolean;                    // false면 4.1의 "비활성" 표시
};
```

- 레시피가 0개여도 묶음은 3개 온다. 4.2의 "빈 목록"은 세 묶음의 `totalCount`가 모두 0일 때다.
- 추가한 레시피는 그 묶음의 맨 뒤에 온다.

### `getRecipeFormIngredients()`

| | |
|---|---|
| 입력 | 없음 |
| 출력 | `Promise<RecipeFormIngredient[]>`. 이름 가나다순 (4.3의 선택 칸 순서) |

```ts
type RecipeFormIngredient = {
  id: number;                    // 재료 줄의 ingredientId로 돌려보낸다
  name: string;
  category: IngredientCategory;
  unit: IngredientUnit | null;   // 분량 입력 칸 옆의 단위 글자. noAmount면 null
  noAmount: boolean;             // true면 분량 입력 칸 대신 `분량 없음 · 상시 재고` (B-18 11번)
  coupangQuery: string;          // `쿠팡 검색어: 돼지 목살 구이용`
};
```

- `noAmount`가 `true`인 재료는 N5의 고정 5개(김치, 다진마늘, 고추장, 올리브유, 소금·후추)뿐이다. 단백질 파우더, 그리고 설정에서 상시 재고로 추가한 양파 같은 재료는 `false`이고 분량을 받는다 (B-18 12번, B-23 9번, 2026-11-29 결정). 화면은 상시 재고 여부가 아니라 이 값으로 분량 칸을 가린다.
- 새 재료는 항상 단위가 있으므로 `noAmount: false`다.

### `getRecipeEditView(recipeId)`

| | |
|---|---|
| 입력 | `recipeId`: 레시피 id. 주소의 글자(`"12"`)를 그대로 넘겨도 된다 |
| 출력 | `Promise<RecipeEditView \| null>`. 그런 레시피가 없거나 id가 양의 정수가 아니면 `null` (4.5의 "레시피를 찾을 수 없습니다", F-09 9번) |
| 실패 | DB 오류면 예외 (4.5의 "수정 폼 읽기 실패") |

```ts
type RecipeEditView = {
  recipe: RecipeDetail;
  ingredients: readonly RecipeFormIngredient[];   // getRecipeFormIngredients()와 같다
};

type RecipeDetail = RecipeListItem & {
  lines: readonly { ingredientId: number; amount: number | null }[];   // 재료 id순. 분량 없는 재료는 null
};
```

- 재료 줄의 순서는 재료 id순이다 (시드 재료의 순서: 단백질 → 탄수화물 → 채소·양념, 새로 만든 재료는 뒤). 레시피에 줄 순서를 따로 저장하지 않으므로 저장한 뒤 다시 열면 이 순서로 정리돼 있다.
- 줄의 재료 이름·단위·검색어는 `ingredients`에서 `ingredientId`로 찾는다.

### `addRecipe(input)` (추가)

| | |
|---|---|
| 입력 | `RecipeFormInput`. 폼의 값 그대로 넘겨도 된다 (숫자 항목은 숫자나 숫자 모양의 글자, 빈 칸은 `""`이나 `null`) |
| 출력 | `Promise<AddRecipeResult>` |
| 실패 | 입력이 잘못되면 값(`invalid_input`), DB 오류는 예외 (6장) |

```ts
type RecipeFormInput = {
  slot?: string | null;            // "lunch" | "dinner" | "snack". 수정에서는 생략해도 된다
  name: string;                    // 최대 40자. 앞뒤 공백은 지운다
  mainProtein: string | null;      // MAIN_PROTEINS 중 하나. 간식은 null이나 ""
  kcal: string | number | null;    // 1 이상의 정수
  proteinG: string | number | null;   // 0 이상의 정수
  ingredients: readonly RecipeLineInput[];   // 1줄 이상. 화면의 재료 카드 순서 그대로
};

type RecipeLineInput =
  | {
      kind: "existing";                          // 선택 칸에서 기존 재료를 골랐거나, 아직 고르지 않은 카드
      ingredientId: number | string | null;      // 고르지 않았으면 null. 선택 칸의 글자 값("12")도 된다
      amount: string | number | null;            // noAmount 재료면 null이나 ""
      coupangQuery?: string | null;              // "고치기"로 검색어를 바꿨을 때만. 생략·null이면 그대로, ""이면 재료 이름
    }
  | {
      kind: "new";                               // `+ 새 재료 만들기`
      name: string;
      category: string | null;                   // INGREDIENT_CATEGORIES 중 하나
      unit: string | null;                       // INGREDIENT_UNITS 중 하나
      coupangQuery: string | null;               // 비우면 재료 이름 (Q10)
      amount: string | number | null;
    };

type AddRecipeResult =
  | { ok: true; recipeId: number }
  | RecipeInputRefusal;

type RecipeInputRefusal = {
  ok: false;
  reason: "invalid_input";
  errors: RecipeFieldError[];         // 레시피 항목의 오류
  lineErrors: RecipeLineError[];      // 재료 줄의 오류
};

type RecipeFieldError = { field: RecipeField; code: RecipeErrorCode };
type RecipeLineError = { line: number; field: RecipeLineField; code: RecipeErrorCode };   // line은 ingredients 배열의 번호 (0부터)

type RecipeField = "slot" | "name" | "mainProtein" | "kcal" | "proteinG" | "ingredients";
type RecipeLineField = "ingredient" | "amount" | "coupangQuery" | "newName" | "category" | "unit";
```

- 새 레시피는 활성이다. 새 재료는 상시 재고가 아니고 구매 묶음이 없다 (필요량 그대로 산다).
- 새 재료와 고친 검색어는 레시피와 같은 트랜잭션에서 저장된다. 거절되면 새 재료도 생기지 않는다.
- 고친 검색어는 그 재료를 쓰는 **모든** 레시피의 장보기 링크에 적용된다 (4.3의 도움말).
- 싫어하는 재료(예: 새 재료 "브로콜리")는 막지 않는다 (S3).
- 한 항목(한 줄의 한 칸)에 오류는 하나만 온다. 하나라도 잘못되면 아무것도 저장하지 않는다.
- 4.4의 실패 알림 `고칠 곳이 {N}곳`의 N은 `errors.length + lineErrors.length`다.

**오류 코드와 4.4의 문구** (`RECIPE_ERROR_CODES`, `domain/recipe-input.ts`)

| `field` | `code` | 상황 | 4.4의 문구 |
|---|---|---|---|
| `slot` | `required` | 고르지 않음 | 슬롯을 골라 주세요. |
| `slot` | `invalid_choice` | 점심·저녁·간식이 아님 | 표에 없다 |
| `name` | `required` | 비어 있음 (공백만 포함) | 이름을 입력해 주세요. |
| `name` | `too_long` | 40자 초과 | 표에 없다 (입력 칸이 40자에서 막는다) |
| `mainProtein` | `required` | 점심·저녁인데 고르지 않음 | 주 단백질을 골라 주세요. |
| `mainProtein` | `invalid_choice` | 5개 분류가 아님 | 표에 없다 |
| `mainProtein` | `not_allowed` | 간식인데 값이 있음 | 표에 없다 (화면은 간식이면 보내지 않는다) |
| `kcal` | `required` | 비어 있음 | 칼로리를 입력해 주세요. |
| `kcal` | `not_integer` / `out_of_range` | 숫자·정수가 아님 / 0 이하 | 칼로리는 1 이상의 숫자로 입력해 주세요. |
| `proteinG` | `required` | 비어 있음 | 단백질을 입력해 주세요. |
| `proteinG` | `not_integer` / `out_of_range` | 숫자·정수가 아님 / 음수 | 단백질은 0 이상의 숫자로 입력해 주세요. |
| `ingredients` | `required` | 재료가 0줄 | 재료를 1개 이상 넣어 주세요. |
| 줄 `ingredient` | `required` | 재료를 고르지 않음 | 재료를 골라 주세요. |
| 줄 `ingredient` | `duplicate` | 같은 재료가 앞 줄에 이미 있음 (뒤 줄에 온다) | 같은 재료가 이미 있습니다. 한 줄로 합쳐 주세요. |
| 줄 `ingredient` | `unknown_ingredient` | 그런 재료가 없음 | 표에 없다 |
| 줄 `amount` | `required` / `not_number` / `out_of_range` | 비었음 / 숫자가 아님 / 0 이하이거나 999,999.99 초과 | 분량은 0보다 큰 숫자로 입력해 주세요. |
| 줄 `amount` | `too_precise` | 소수 셋째 자리 이상 (`0.333`). DB가 소수 둘째 자리까지 저장한다 | 분량은 소수 둘째 자리까지 입력해 주세요. |
| 줄 `amount` | `not_allowed` | 분량을 정하지 않는 재료(`noAmount`)에 분량이 있음 | 이 재료는 분량을 정하지 않습니다. 다시 저장해 주세요. (입력 칸이 없으므로 카드의 `분량 없음 · 상시 재고` 아래. 화면은 이런 줄의 분량을 늘 비워 보내 보통은 나오지 않는다) |
| 줄 `newName` | `required` | 새 재료 이름이 비었음 | 새 재료의 이름을 입력해 주세요. |
| 줄 `newName` | `name_taken` | 기존 재료와 같은 이름 | 같은 이름의 재료가 이미 있습니다. 목록에서 골라 주세요. |
| 줄 `newName` | `duplicate` | 앞 줄의 새 재료와 같은 이름 | 같은 이름의 새 재료가 위 줄에 있습니다. 한 줄로 합쳐 주세요. |
| 줄 `category` | `required` / `invalid_choice` | 고르지 않음 / 3개가 아님 | 카테고리를 골라 주세요. |
| 줄 `unit` | `required` / `invalid_choice` | 고르지 않음 / 6개가 아님 | 단위를 골라 주세요. |
| 줄 `coupangQuery` | `not_text` | 글자가 아님 | 표에 없다 |
| `name`, 줄 `newName` | `not_text` | 글자가 아님 | 표에 없다 |

- "표에 없다"는 화면이 그대로 값을 보내면 나오지 않는 경우다. 나오면 4.4의 맨 아래 줄 **이 항목을 확인해 주세요.**를 그 항목 아래에 보인다.
- 분량이 `noAmount`가 아닌 재료에서 비었으면 상시 재고 품목이어도 `required`다 (단백질 파우더, 상시 재고로 추가한 양파. B-18 12번).
- `parseRecipeInput(input, known)`(`domain/recipe-input.ts`)은 순수 함수라 화면에서 미리 검사하는 데 써도 된다. `known`은 `getRecipeFormIngredients()`의 값을 넘기면 된다. 저장 여부는 서버가 정한다.

```ts
await addRecipe({
  slot: "dinner", name: "테스트 닭다리", mainProtein: "chicken", kcal: "700", proteinG: "60",
  ingredients: [
    { kind: "existing", ingredientId: 10, amount: "200" },            // 닭가슴살 200 g
    { kind: "existing", ingredientId: 13, amount: "1" },              // 현미밥 1개
    { kind: "existing", ingredientId: 16, amount: null },             // 김치 (noAmount)
    { kind: "new", name: "부채살", category: "protein", unit: "g", coupangQuery: "", amount: "100" },
  ],
});
// { ok: true, recipeId: 20 }   (부채살의 검색어는 "부채살")

await addRecipe({
  slot: "dinner", name: "", mainProtein: "chicken", kcal: "0", proteinG: "60",
  ingredients: [
    { kind: "existing", ingredientId: 10, amount: "" },
    { kind: "existing", ingredientId: null, amount: null },
  ],
});
// { ok: false, reason: "invalid_input",
//   errors: [{ field: "name", code: "required" }, { field: "kcal", code: "out_of_range" }],
//   lineErrors: [{ line: 0, field: "amount", code: "required" }, { line: 1, field: "ingredient", code: "required" }] }
// (id 값은 예다. 실제 DB의 id에 뜻을 두지 않는다)
```

### `updateRecipe(input)` (수정)

| | |
|---|---|
| 입력 | `RecipeFormInput & { recipeId: number }`. 재료 줄은 **바뀐 뒤의 전체 줄**을 보낸다 (보내지 않은 재료는 레시피에서 빠진다) |
| 출력 | `Promise<UpdateRecipeResult>` |

```ts
type UpdateRecipeResult =
  | { ok: true; recipeId: number }
  | RecipeInputRefusal                                    // addRecipe와 같다
  | { ok: false; reason: "not_found" | "slot_locked" };
```

| `reason` | 언제 | 화면 |
|---|---|---|
| `invalid_input` | 입력이 잘못됨 | 4.4 (addRecipe와 같다) |
| `slot_locked` | 지금과 다른 `slot`을 보냄 (L2, B-18 10번). 아무것도 바뀌지 않는다 | 표에 없다. 수정 폼은 슬롯을 바꿀 수 없어 나오지 않는다 |
| `not_found` | 그런 레시피가 없음 | 표에 없다. 다른 탭에서 볼 일이 없는 상황이다. "지금은 할 수 없는 동작입니다…"(13장 표 아래 문단과 같다) |

- `slot`은 생략하거나 지금 슬롯을 그대로 보낸다. 주 단백질 검사는 지금 슬롯 기준이다.
- 활성 여부는 이 함수가 바꾸지 않는다.

```ts
await updateRecipe({ recipeId: 2, name: "소고기 안심 + 밥", mainProtein: "beef", kcal: "680", proteinG: "53",
  ingredients: [ /* getRecipeEditView의 lines를 폼에서 고친 것 */ ] });
// { ok: true, recipeId: 2 }   이 레시피가 든 저장된 식단의 하루 합계도 680으로 계산된다

await updateRecipe({ recipeId: 2, slot: "dinner", /* ... */ });
// { ok: false, reason: "slot_locked" }
```

### `setRecipeActive({ recipeId, isActive })` (비활성화·다시 활성화)

| | |
|---|---|
| 입력 | `recipeId`: 레시피 id. `isActive`: 바뀐 뒤의 값 (비활성화는 `false`, 다시 활성화는 `true`) |
| 출력 | `Promise<SetRecipeActiveResult>` |

```ts
type SetRecipeActiveResult =
  | { ok: true; isActive: boolean }
  | { ok: false; reason: "invalid_input" | "not_found" };   // isActive가 참/거짓이 아님 / 그런 레시피가 없음
```

- 폼의 다른 입력은 저장하지 않는다 (4.5). 같은 값으로 다시 불러도 `ok`다.
- 두 거절 사유는 4.5의 표에 없다. 화면이 받은 값을 그대로 보내면 나오지 않는다.

```ts
await setRecipeActive({ recipeId: 2, isActive: false });   // { ok: true, isActive: false }
await setRecipeActive({ recipeId: 2, isActive: true });    // { ok: true, isActive: true }
```

**서버 액션 (fe가 F-08·F-09에서 만든다)**

17장의 `saveShoppingCheckAction`과 같은 모양으로 얇게 둔다: `data/` 함수 하나를 부르고, 화면을 다시 그리게 하고, 결과를 돌려준다. 세 쓰기 모두 같은 경로를 다시 그린다.

```ts
"use server";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { addRecipe, setRecipeActive, updateRecipe } from "@/data/recipes";
import type { AddRecipeResult, RecipeFormInput, SetRecipeActiveResult, UpdateRecipeResult } from "@/domain/recipe-input";
import type { UnexpectedFailure } from "@/domain/write-result";

function refreshRecipeScreens() {
  revalidatePath("/recipes", "layout");   // 목록과 그 아래의 추가·수정 폼 주소 전부
  revalidatePath("/");                    // 식단 화면: 칸의 칼로리·이름, 하루 합계, 교체 후보
  revalidatePath("/shopping");            // 장보기: 재료·분량, 쿠팡 검색어
}

export async function updateRecipeAction(
  input: RecipeFormInput & { recipeId: number },
): Promise<UpdateRecipeResult | UnexpectedFailure> {
  try {
    const result = await updateRecipe(input);
    refreshRecipeScreens();
    return result;
  } catch (error) {
    unstable_rethrow(error);                                  // docs/stack.md 12.2의 2번
    console.error("[레시피] 수정을 저장하지 못했습니다", error);   // 12.2의 1번
    return { ok: false, reason: "unexpected" };
  }
}
// addRecipeAction(input: RecipeFormInput), setRecipeActiveAction(input: { recipeId: number; isActive: boolean })도 같은 모양
// (v1 웹 이력. 서버 액션과 함께 타입 SetRecipeActiveInput도 B2-24에서 지웠다)
```

- **`revalidatePath` 대상은 `/recipes`(layout), `/`, `/shopping` 셋이다.** `"layout"`을 붙이면 `/recipes` 아래의 폼 주소(주소는 fe가 정한다)까지 함께 다시 그린다. 식단 화면과 장보기는 주가 주소의 값이라 경로 하나로 모든 주가 갱신된다.
- 거절(`ok: false`)일 때는 아무것도 바뀌지 않았으므로 다시 그리지 않아도 된다. 위 예시처럼 늘 불러도 틀리지는 않는다.
- **저장 실패 (V5)**: 예상 못 한 오류면 `{ ok: false, reason: "unexpected" }`. 폼은 입력하던 값(재료 줄 포함)을 그대로 두고 알림 줄에 1.9의 문구를 보인다. 비활성화·다시 활성화는 "식단에 쓰기" 카드 안에 보인다 (4.5의 표).
- 저장이 성공하면 목록으로 돌아간다 (4.5). 이동(`redirect`)을 서버 액션 안에서 할지 화면에서 할지는 fe가 정한다. 서버 액션 안에서 `redirect`를 부르면 그 신호를 `unstable_rethrow`가 다시 던진다.

### 함께 쓰는 순수 함수

| 함수 | 파일 | 하는 일 |
|---|---|---|
| `parseRecipeInput(input, known)` | `domain/recipe-input.ts` | 입력 검사. `addRecipe`·`updateRecipe`가 저장 전에 부른다 |
| `buildRecipeListView(recipes)` | `domain/recipe-pool-view.ts` | 슬롯 묶음 3개로 나눈다 |
| `buildRecipeFormIngredients(rows)` | `domain/recipe-pool-view.ts` | 재료를 가나다순으로 고르고 `noAmount`를 붙인다 |

## 19. 상시 재고 품목 (B-23)

이 장에서 절 번호만 적은 것(5.5, 1.9)은 `docs/design.md`의 절이다.

설정 화면의 "상시 재고 품목" 카드(5.5, F-10)가 부르는 함수는 `data/staples.ts`에 있다 (서버 전용). 타입과 순수 함수는 `domain/staple-settings.ts`에 있어 클라이언트 컴포넌트가 가져다 쓸 수 있다. 영양 기준·치팅밀의 `getSettings`·`saveSettings`(7장)와는 따로다. 카드는 누를 때마다 바로 저장하고, 위쪽의 저장 버튼은 상시 재고를 저장하지 않는다 (5.5).

| 카드의 자리 | 함수 | 하는 일 |
|---|---|---|
| 품목 줄과 추가 줄의 선택 칸 | `getStapleSettingsView()` | 상시 재고 품목(해제할 수 있는지 포함)과 추가할 수 있는 재료를 한 번에 |
| `추가` 버튼 | `setStapleIngredient({ ingredientId, isStaple: true })` | 상시 재고로 추가 |
| `해제` 버튼 | `setStapleIngredient({ ingredientId, isStaple: false })` | 상시 재고에서 해제 |

**상시 재고를 바꾸면 어디에 반영되나**

| 화면 | 반영 |
|---|---|
| 장보기 (확정된 주 전부. 과거 주 포함) | 바뀐다. 장보기는 읽을 때마다 지금의 상시 재고로 합산한다. 추가한 품목은 수량 없이 `kind: "stock_check"`("재고 확인"), 해제한 품목은 `kind: "quantity"`로 수량과 구매량이 나온다 (B-23 3·4·6번) |
| 저장된 식단, "집에 있음" 체크 | 바뀌지 않는다 (B-23 8번). 양파를 체크해 둔 주에 양파를 추가했다가 해제해도 체크는 그대로다 |
| 레시피 폼의 재료 목록 (`getRecipeFormIngredients`, 18장) | **바뀌지 않는다.** `noAmount`는 상시 재고 여부가 아니라 재료의 단위로 정한다. 양파를 상시 재고로 추가해도 `noAmount: false`이고, 레시피에 양파를 넣을 때 분량이 비면 `required`로 거절된다 (B-23 9번, B-18 11·12번, 2026-11-29 결정). 분량을 정하지 않는 품목은 N5의 고정 5개뿐이다 |
| 식단 화면 | 상시 재고를 보여 주지 않는다. 생성·교체 후보에도 쓰이지 않는다 |

### `getStapleSettingsView()`

| | |
|---|---|
| 입력 | 없음 |
| 출력 | `Promise<StapleSettingsView>` |
| 실패 | DB 오류면 예외 (설정 화면의 읽기 실패) |

```ts
type StapleSettingsView = {
  staples: readonly StapleItem[];    // 해제할 수 없는 5개가 먼저(재료 순서), 그 뒤에 해제할 수 있는 품목(이름 가나다순) (5.5)
  options: readonly StapleOption[];  // 추가 줄의 선택 칸. 상시 재고가 아닌 재료 전부, 이름 가나다순
};

type StapleItem = {
  id: number;           // 해제할 때 ingredientId로 돌려보낸다
  name: string;
  removable: boolean;   // false면 `lock` + `해제 불가`, true면 `해제` 버튼
};

type StapleOption = { id: number; name: string };
```

- 시드 직후: `staples`는 김치, 다진마늘, 고추장, 올리브유, 소금·후추(모두 `removable: false`), 단백질 파우더(`removable: true`) 6개. `options`는 17개이고 양파가 있다 (B-23 1·2번).
- 해제할 수 없는 품목은 단위가 없는 재료(분량을 정하지 않는 5개)뿐이다. 레시피 화면에서 새로 만든 재료는 늘 단위가 있으므로, 상시 재고로 추가해도 해제할 수 있다.
- 레시피 화면에서 새 재료를 만들면 `options`에 나타난다 (새 재료는 상시 재고가 아니다. 18장).

### `setStapleIngredient({ ingredientId, isStaple })` (추가·해제)

| | |
|---|---|
| 입력 | `ingredientId`: 재료 id. 선택 칸의 글자 값(`"12"`)을 그대로 넘겨도 된다. `isStaple`: 바뀐 뒤의 값 (추가는 `true`, 해제는 `false`) |
| 출력 | `Promise<SetStapleIngredientResult>` |
| 실패 | 규칙에 따른 거절은 값, DB 오류는 예외 (6장) |

```ts
type SetStapleIngredientInput = { ingredientId: number; isStaple: boolean };

type SetStapleIngredientResult =
  | { ok: true; isStaple: boolean }
  | { ok: false; reason: "invalid_input" | "unknown_ingredient" | "not_removable" };
```

| `reason` | 언제 | 화면 |
|---|---|---|
| `not_removable` | 분량을 정하지 않는 5개를 해제하려 함 (B-23 5번, N5). 상시 재고 그대로다 | 5.5에 없다. 그 품목에는 `해제` 버튼이 없어 나오지 않는다 |
| `unknown_ingredient` | 그런 재료가 없음. 아무것도 바뀌지 않는다 (B-23 7번) | 5.5에 없다. 화면이 받은 id를 그대로 보내면 나오지 않는다 |
| `invalid_input` | id가 양의 정수가 아니거나 `isStaple`이 참/거짓이 아님 | 5.5에 없다 |

- 이미 그 상태면 바뀌는 것 없이 `ok`다: 이미 상시 재고인 품목을 다시 추가, 상시 재고가 아닌 품목을 해제 (B-23 7번). 상시 재고는 재료마다 참/거짓 한 칸이라 두 번 눌러도 중복 줄이 생기지 않는다.
- 5.5에 없는 세 거절이 나오면 저장 실패 자리(추가는 추가 줄 아래, 해제는 그 품목 줄 아래)에 13장 표 아래 문단과 같이 "지금은 할 수 없는 동작입니다…"로 보이면 된다. 품목 줄은 하기 전 그대로다.

```ts
const onion = view.options.find((option) => option.name === "양파")!;
await setStapleIngredient({ ingredientId: onion.id, isStaple: true });    // { ok: true, isStaple: true }
await setStapleIngredient({ ingredientId: onion.id, isStaple: false });   // { ok: true, isStaple: false }

const kimchi = view.staples.find((item) => item.name === "김치")!;         // removable: false
await setStapleIngredient({ ingredientId: kimchi.id, isStaple: false });
// { ok: false, reason: "not_removable" }  (김치는 상시 재고 그대로)
```

**서버 액션 (fe가 F-10에서 만든다)**

17장의 `saveShoppingCheckAction`과 같은 모양으로 얇게 둔다: `setStapleIngredient` 하나를 부르고, 화면을 다시 그리게 하고, 결과를 돌려준다.

```ts
"use server";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { setStapleIngredient } from "@/data/staples";
import type { SetStapleIngredientInput, SetStapleIngredientResult } from "@/domain/staple-settings";
import type { UnexpectedFailure } from "@/domain/write-result";

export async function setStapleIngredientAction(
  input: SetStapleIngredientInput,
): Promise<SetStapleIngredientResult | UnexpectedFailure> {
  try {
    const result = await setStapleIngredient(input);
    revalidatePath("/settings");   // 상시 재고 카드의 품목 줄과 선택 칸
    revalidatePath("/shopping");   // "재고 확인" ↔ 수량
    return result;
  } catch (error) {
    unstable_rethrow(error);                                         // docs/stack.md 12.2의 2번
    console.error("[설정] 상시 재고를 저장하지 못했습니다", error);   // 12.2의 1번
    return { ok: false, reason: "unexpected" };
  }
}
```

- **`revalidatePath` 대상은 `/settings`와 `/shopping` 둘이다.** 장보기는 주가 주소의 값이라 경로 하나로 모든 주가 갱신된다.
- **`/recipes`(레시피 폼)와 `/`(식단)는 갱신하지 않는다.** 레시피 폼의 `noAmount`와 `분량 없음 · 상시 재고` 표시는 재료의 단위로 정해서 상시 재고를 바꿔도 달라지지 않는다 (위 표). 식단 화면은 상시 재고를 보여 주지 않는다.
- 거절(`ok: false`)일 때는 아무것도 바뀌지 않았으므로 다시 그리지 않아도 된다. 위 예시처럼 늘 불러도 틀리지는 않는다.
- **저장 실패 (V5)**: 예상 못 한 오류면 `{ ok: false, reason: "unexpected" }`. 5.5대로 추가는 추가 줄 아래, 해제는 그 품목 줄 아래에 1.9의 문구를 보인다. 품목 줄은 하기 전 그대로이고 선택 칸에 골라 둔 값도 남는다.

### 함께 쓰는 순수 함수

| 함수 | 파일 | 하는 일 |
|---|---|---|
| `buildStapleSettingsView(rows)` | `domain/staple-settings.ts` | 재료를 품목 줄과 선택 칸으로 나누고 순서를 정한다. `getStapleSettingsView`가 쓴다 |
| `isRemovableStaple(unit)` | `domain/staple-settings.ts` | 해제할 수 있는지 (단위가 있으면 `true`). `setStapleIngredient`도 이것으로 판단한다 |

## 20. 아직 없는 것

화면이 부를 함수는 모두 이 문서에 있다. 새 티켓에서 화면이 부를 함수가 생기면 그 티켓에서 이 문서에 이름·입력·출력·예시를 적는다.
