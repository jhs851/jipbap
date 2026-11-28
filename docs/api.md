# be가 fe에게 주는 것 (함수와 타입)

- 작성: be. 2026-11-28에 B-02(DB 스키마), B-03·B-04(시드), B-05(설정), B-06~B-12(식단 생성, 하루 판정, 교체 후보)까지 반영했다.
- 이 문서는 티켓이 끝날 때마다 늘어난다. 지금 있는 것은 **값의 규칙, 값 종류(타입), 테이블별 타입, 시드가 넣는 데이터, 쓰기 결과의 모양, 설정 읽기·저장, 식단 생성·하루 판정·교체 후보의 순수 함수**다. 주간 식단을 저장하고 불러오는 함수는 아직 없다. 맨 아래 "아직 없는 것"에 어느 티켓에서 생기는지 적었다.
- 화면이 지금 바로 쓸 수 있는 것: `getSettings`, `saveSettings`(7장), `judgeDay`(9장). 8장과 10장의 함수는 B-13·B-14의 `data/` 함수가 불러 쓰고, 화면은 그 결과를 받는다.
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
- 거절 사유 코드는 함수마다 아래 장에 적는다. 지금 있는 것: 설정 저장의 `invalid_input`(7장), 식단 생성의 3가지(8장), 교체 후보와 외식·스킵 표시의 `cheat_cell`(10장).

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

`domain/`의 순수 함수다. DB에 접속하지 않고, 같은 입력과 같은 난수 시드면 항상 같은 식단이 나온다. 화면이 직접 부를 일은 없다. B-13의 `data/` 함수가 DB에서 입력을 모아 부르고 결과를 저장한다. 여기에는 그 함수가 주고받을 타입을 적는다.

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
// { date: "2026-11-30", slot: "lunch",  kind: "recipe",  recipeId: 3 }    제육볶음 + 밥
// { date: "2026-11-30", slot: "snack",  kind: "recipe",  recipeId: 16 }   셰이크 2스쿱 + 바나나
// { date: "2026-11-30", slot: "dinner", kind: "recipe",  recipeId: 13 }   닭가슴살 스테이크 + 밥
// { date: "2026-12-02", slot: "lunch",  kind: "recipe",  recipeId: 2 }
// { date: "2026-12-02", slot: "snack",  kind: "recipe",  recipeId: 18 }
// { date: "2026-12-02", slot: "dinner", kind: "eat_out", recipeId: null }
// { date: "2026-12-06", slot: "lunch",  kind: "cheat",   recipeId: null }
// { date: "2026-12-06", slot: "snack",  kind: "recipe",  recipeId: 17 }
// { date: "2026-12-06", slot: "dinner", kind: "recipe",  recipeId: 11 }   대구 구이 + 밥

// result.days (앞의 3일)
// { date: "2026-11-30", verdict: { kcal: 1695, proteinG: 160, status: "met", reasons: [] } }
// { date: "2026-12-01", verdict: { kcal: 1735, proteinG: 165, status: "met", reasons: [] } }
// { date: "2026-12-02", verdict: { kcal: 870,  proteinG: 78,  status: "excluded", reasons: [] } }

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

알아 둘 것:

- 판정 제외인 날(치팅·외식·스킵이 있는 날)의 간식은 규칙 5가 없어서 활성 간식 가운데 아무것이나 나온다.
- 가벼운 메뉴는 스키마에 표시가 없어 **이름**으로 가린다. 레시피 이름을 바꾸면 가벼운 메뉴로 보지 않는다.
- 규칙 2의 "같은 메뉴"는 한 주 안의 반복을 막지 않는다. 월·수·금에 같은 메뉴가 나올 수 있다.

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

둘 다 `domain/`의 순수 함수다. 화면은 후보 목록을 주간 식단과 함께 받는다 (R2, B-14 8번에서 `data/` 함수가 칸마다 붙여 준다). 저장은 B-14다.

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
};
```

후보가 지키는 것 (Q5):

- 같은 끼니 풀의 활성 레시피이고, 지금 들어 있는 레시피가 아니다.
- 규칙 2: 전날과 다음 날의 점심·저녁에 같은 이름이 없다. 월요일은 앞 주 일요일, 일요일은 뒤 주 월요일과 비교한다.
- 규칙 3: 같은 날의 다른 끼니(점심 ↔ 저녁)와 주 단백질이 겹치지 않는다.
- 규칙 5: 넣은 뒤 그 날이 기준 충족이다. 지금 간식으로 안 되면 간식을 바꿔서 되는 경우까지 후보이고, 그때 `snackChange`에 바뀔 간식이 들어 있다. 바뀔 간식은 기준을 맞추는 활성 간식 가운데 하루 칼로리가 기준 칼로리에 가장 가까운 것이다.
- 넣은 뒤에도 판정 제외인 날(치팅·외식·스킵이 남는 날)의 칸에는 규칙 5를 적용하지 않는다 (Q4).
- 규칙 4와 규칙 6(가벼운 저녁)은 적용하지 않는다.
- 간식 칸의 후보에는 규칙 2·3이 없다. 그 날을 기준 충족으로 만드는 간식만 나온다.
- 순서는 풀에 적힌 순서다 (`recipes`의 순서). 무작위가 없어서 같은 입력이면 같은 목록이다.
- **외식·스킵 칸**을 가리키면 "그 칸을 다시 채울 때 넣을 수 있는 레시피"가 같은 규칙으로 나온다. 표시를 해제할 때(B-14 4번) 쓴다.

```ts
findSwapCandidates({
  plan,                                           // 위 8장 예시의 식단
  target: { date: "2026-11-30", slot: "lunch" },  // 월요일 점심 (지금 제육볶음 + 밥)
  recipes,
  standard: { dailyKcal: 1800, dailyProteinG: 165 },
  boundary: { previousSundayMenuNames: ["돼지 목살 구이 + 밥"], nextMondayMenuNames: [] },
});
// { ok: true, candidates: [
//   { recipeId: 2, snackChange: null },   소고기 안심 + 밥
//   { recipeId: 4, snackChange: null },   오징어볶음 + 밥
//   { recipeId: 5, snackChange: null },   차돌박이 숙주볶음 + 밥
//   { recipeId: 6, snackChange: null } ]  두부 김치찌개 + 밥
// }
// "돼지 목살 구이 + 밥"은 앞 주 일요일 저녁과 같은 이름이라 없다.

// 간식이 함께 바뀌는 후보의 모양
// { recipeId: 3, snackChange: { fromRecipeId: 19, toRecipeId: 16 } }
//   제육볶음 + 밥을 넣으면 셰이크 1스쿱 + 삶은 계란 → 셰이크 2스쿱 + 바나나

// 치팅 칸
// { ok: false, reason: "cheat_cell" }
```

**알아 둘 동작**: 하루 기준이 풀로는 맞출 수 없는 값이면(예: 단백질 200 g) 판정 대상 날의 점심·저녁 후보는 빈 배열이다. 규칙 5를 지키는 후보가 없기 때문이다. 화면은 `docs/design.md` 2.6의 "바꿀 수 있는 메뉴가 없습니다"를 보이게 된다.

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

- 아래 순서의 규칙을 지키려고 위 순서의 규칙을 깨지 않는다. 예: 두부 레시피를 넣으면 그 날 기준이 깨질 때는 두부를 넣지 않는다 (규칙 5 > 규칙 4). 일요일 저녁에 닭가슴살을 넣으면 닭이 한도를 더 넘길 때는 다른 저녁을 넣는다 (규칙 4 > 규칙 6).
- "벗어난 정도"는 칼로리가 범위를 벗어난 비율과 단백질이 하한에 못 미친 비율을 더한 값이다.
- 한 가지 한계: 규칙 4와 6을 맞추는 한 주를 찾는 일에는 탐색 횟수의 한도가 있다. 시드 풀 크기에서는 한도에 닿지 않아 항상 위 표대로다. 풀이 수십 개로 커지고 규칙 4를 지키는 한 주가 아주 드문 경우에는, 지킬 수 있는데도 규칙 4나 6을 한 단계 더 포기할 수 있다. 그때도 "반드시"와 규칙 5는 깨지지 않는다.
- 교체 후보(10장)에는 규칙 2·3·5만 적용한다. 규칙 4와 6은 생성할 때만 본다 (Q5).

## 12. 아직 없는 것

화면이 부를 함수는 아래 티켓에서 생기고, 그때 이 문서에 이름·입력·출력·예시를 적는다.

| 무엇 | 티켓 |
|---|---|
| 주간 식단 불러오기·저장·확정, 끼니 변경 | B-13, B-14 |
| 장보기 합산, 구매량, 쿠팡 링크, "집에 있음" 체크 | B-15 ~ B-17 |
| 레시피 추가·수정·비활성화, 재료 목록 | B-18 |
| "오늘"과 "보여줄 주" 순수 함수 | B-20 |
| E2E 준비물 (오늘 고정, DB 초기화 명령) | B-21 |
| 상시 재고 추가·해제 | B-23 |
