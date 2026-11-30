import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// 문서에 대한 인수 조건. docs/api.md는 be가 fe에게 넘기는 유일한 통로라서(팀원끼리 대화하지 못한다)
// 함수 이름이 문서에서 빠지지 않았는지를 테스트로 잡아 둔다. 내용이 맞는지는 사람이 읽어 확인한다.

const API_DOC = readFileSync(resolve(process.cwd(), "docs/api.md"), "utf8");

function sectionOf(heading: string): string {
  const start = API_DOC.indexOf(heading);
  if (start < 0) throw new Error(`docs/api.md에 "${heading}"이 없다`);
  const next = API_DOC.indexOf("\n## ", start + heading.length);
  return API_DOC.slice(start, next < 0 ? undefined : next);
}

describe("B-06 8번: docs/api.md에 생성 함수의 이름, 입력, 출력, 예시가 있다", () => {
  const section = sectionOf("## 8. 식단 생성");

  it("함수 이름과 파일", () => {
    expect(section).toContain("generateWeekPlan(input)");
    expect(section).toContain("domain/generate-week-plan.ts");
  });

  it("입력의 여섯 항목", () => {
    for (const field of [
      "weekStart",
      "recipes",
      "settings",
      "fixedMeals",
      "boundary",
      "seed",
    ]) {
      expect(section, field).toContain(`| \`${field}\` |`);
    }
  });

  it("출력의 항목과 거절 사유", () => {
    for (const name of [
      "GenerateWeekPlanResult",
      "plan: WeekPlan",
      "days:",
      "missedDays:",
      "lunch_recipes_too_few",
      "dinner_recipes_too_few",
      "not_enough_recipes",
    ]) {
      expect(section, name).toContain(name);
    }
  });

  it("예시", () => {
    expect(section).toContain("const result = generateWeekPlan({");
    expect(section).toContain("// result.plan.items");
  });
});

describe("B-10 7번: docs/api.md에 규칙 우선순위가 있다", () => {
  const section = sectionOf("## 11. 규칙의 우선순위");

  it("절대 깨지 않는 규칙과 그때의 동작", () => {
    expect(section).toMatch(
      /\| 반드시 \| 규칙 1.*규칙 2.*규칙 3.*규칙 7.*치팅 고정/,
    );
    expect(section).toContain("식단을 만들지 않는다");
  });

  it("완화되는 순서: 규칙 5 > 규칙 4 > 규칙 6", () => {
    const rule5 = section.indexOf("| 1 | 규칙 5");
    const rule4 = section.indexOf("| 2 | 규칙 4");
    const rule6 = section.indexOf("| 3 | 규칙 6");
    expect(rule5).toBeGreaterThan(0);
    expect(rule4).toBeGreaterThan(rule5);
    expect(rule6).toBeGreaterThan(rule4);
  });
});

describe("B-24 10번: docs/api.md에 규칙 9의 뜻, 우선순위, 양보될 때의 동작이 있다", () => {
  it("8장: 규칙 9의 뜻 (2번까지, 점심·저녁 합쳐, 간식 제외)", () => {
    const section = sectionOf("## 8. 식단 생성");
    expect(section).toMatch(/\| 9 \| .*2번까지.*합쳐 세고.*간식은 세지 않는다/);
  });

  it("11장: 규칙 6 다음 순서가 규칙 9이고, 양보될 때 거절·표시·missedDays 영향이 없다", () => {
    const section = sectionOf("## 11. 규칙의 우선순위");
    const rule6 = section.indexOf("| 3 | 규칙 6");
    const rule9 = section.indexOf("| 4 | 규칙 9");
    expect(rule9).toBeGreaterThan(rule6);
    const row = section.slice(rule9, section.indexOf("\n", rule9));
    expect(row).toContain("거절하지 않고");
    expect(row).toContain("표시하지 않으며");
    expect(row).toContain("`missedDays`에도 영향이 없다");
  });

  it("10장·11장: 교체 후보에는 규칙 9를 적용하지 않는다", () => {
    expect(sectionOf("## 10. 교체 후보")).toContain(
      "규칙 9(한 주 메뉴 반복 2번까지)는 적용하지 않는다",
    );
    expect(sectionOf("## 11. 규칙의 우선순위")).toContain(
      "규칙 4·6·9는 생성할 때만 본다",
    );
  });
});

describe("docs/api.md에 하루 판정, 교체 후보, 설정 함수가 있다 (B-08, B-12, B-05)", () => {
  it("함수 이름", () => {
    for (const name of [
      "judgeDay(meals, standard)",
      "findSwapCandidates(input)",
      "markMealOut(plan, target, kind)",
      "getSettings()",
      "saveSettings(input)",
    ]) {
      expect(API_DOC, name).toContain(name);
    }
  });

  it("설정 저장의 오류 코드 목록 (B-05 3번, R4)", () => {
    const section = sectionOf("## 7. 설정");
    for (const code of [
      "required",
      "not_integer",
      "out_of_range",
      "invalid_choice",
    ]) {
      expect(section, code).toContain(`\`${code}\``);
    }
  });
});

describe("B-20 11번: docs/api.md에 오늘과 보여줄 주 함수의 이름, 입력, 출력, 예시가 있다", () => {
  const section = sectionOf("## 12. 오늘과 보여줄 주");

  it("두 함수의 이름과 파일", () => {
    expect(section).toContain("todayInKorea(now)");
    expect(section).toContain("domain/today.ts");
    expect(section).toContain("resolveWeekToShow(input)");
    expect(section).toContain("domain/week-to-show.ts");
  });

  it("입력 항목과 예시", () => {
    for (const field of ["weekInUrl", "pickedOn", "today"]) {
      expect(section, field).toContain(`| \`${field}\` |`);
    }
    expect(section).toContain(
      'todayInKorea(new Date("2026-12-05T15:00:00Z")); // "2026-12-06"',
    );
    expect(section).toContain("resolveWeekToShow({ weekInUrl:");
  });

  it("B-20 10번: 고른 날 값이 없거나 틀릴 때 무엇이 나오는지 적혀 있다", () => {
    expect(section).toMatch(
      /주는 있는데 `pickedOn`이 없거나 날짜 모양이 아니다.*오늘이 속한 주/,
    );
  });
});

describe("B-12 14번: docs/api.md 10장이 Q5 변경대로 고쳐져 있다", () => {
  const section = sectionOf("## 10. 교체 후보와 외식·스킵 표시");

  it("기준 벗어남인 날의 후보 규칙, 후보마다의 값, 간식을 함께 바꾸는 경우", () => {
    expect(section).toContain("staysMissed: boolean");
    expect(section).toContain('넣은 뒤의 "벗어난 정도"가 지금 이하다');
    expect(section).toContain("**간식을 함께 바꾸는 경우**");
    expect(section).toContain("**알아 둘 동작**");
    expect(section).not.toContain(
      "후보는 빈 배열이다. 규칙 5를 지키는 후보가 없기 때문이다",
    );
  });
});

describe("docs/api.md에 주간 식단과 끼니 변경 함수가 있다 (B-13, B-14)", () => {
  it("함수 이름과 화면이 필요로 하는 값 (docs/design.md 9장)", () => {
    for (const name of [
      "getWeekPlanView(weekStart)",
      "regenerateWeekPlan(weekStart)",
      "confirmWeekPlan(weekStart)",
      "saveMealSwap({ date, slot, recipeId })",
      "saveMealOut({ date, slot, kind })",
      "releaseMealOut({ date, slot })",
      "standard: NutritionStandard",
      "period: WeekPeriod",
      "missedDayCount",
      "swapCandidates",
      "verdict: DayVerdict",
    ]) {
      expect(API_DOC, name).toContain(name);
    }
  });

  it("거절 사유 코드가 전부 적혀 있다", async () => {
    const { PLAN_CHANGE_REFUSALS } = await import("./plan-change.ts");
    const section = sectionOf("## 13. 주간 식단");
    for (const reason of PLAN_CHANGE_REFUSALS) {
      expect(section, reason).toContain(`\`${reason}\``);
    }
  });
});

describe("B-21 3·7번: docs/api.md에 E2E 준비물이 있다", () => {
  const section = sectionOf("## 15. E2E 준비물");

  it("서버의 오늘과 브라우저의 시각을 같은 날짜로 맞추는 방법", () => {
    for (const text of [
      "E2E_TODAY",
      "X-E2E-Today",
      "page.clock.setFixedTime",
      "Vercel",
    ]) {
      expect(section, text).toContain(text);
    }
  });

  it("테스트 시작 상태를 만드는 방법 (be가 준비 함수를 준다)", () => {
    for (const text of [
      "resetE2eDatabase()",
      "insertE2eWeekPlan(spec)",
      'status: "confirmed"',
      '"eat_out"',
      "readE2eServerEnv()",
      "pnpm e2e:db",
      "LOCAL_E2E_PORT",
    ]) {
      expect(section, text).toContain(text);
    }
  });
});

describe("B-15: docs/api.md에 장보기 합산 함수의 이름, 입력, 출력, 예시가 있다", () => {
  const section = sectionOf("## 16. 장보기 합산");

  it("함수 이름, 파일, 입력 항목", () => {
    expect(section).toContain("buildShoppingList(input)");
    expect(section).toContain("domain/shopping-list.ts");
    for (const field of ["saved", "ingredients", "recipeIngredients"]) {
      expect(section, field).toContain(`| \`${field}\` |`);
    }
  });

  it("출력의 품목 종류와 거절 사유, 예시", () => {
    for (const text of [
      'kind: "quantity"',
      'kind: "stock_check"',
      "neededAmount",
      "no_confirmed_plan",
      "const result = buildShoppingList({",
    ]) {
      expect(section, text).toContain(text);
    }
  });
});

describe("B-16: docs/api.md에 장보기 화면 함수의 이름, 입력, 출력, 실패, 캐시 주의, 예시가 있다", () => {
  const section = sectionOf("## 17. 장보기 화면");

  it("함수 이름과 파일, 출력 타입의 항목", () => {
    for (const text of [
      "getShoppingListViewForApp(weekStart)",
      "data/shopping-list.ts",
      "domain/shopping-list-view.ts",
      "period: WeekPeriod",
      "list: null",
      "coupangUrl: string",
      "usages: readonly ShoppingUsage[]",
      "haveAtHome: boolean",
      "purchase: Purchase",
      "packs: readonly PackCount[] | null",
    ]) {
      expect(section, text).toContain(text);
    }
  });

  it("실패 값과 캐시·다시 그리기 주의", () => {
    for (const text of [
      "| 실패 |",
      "'use cache'",
      "<Suspense>",
      "revalidatePath",
      "/shopping",
    ]) {
      expect(section, text).toContain(text);
    }
  });

  it("예시", () => {
    expect(section).toContain(
      'const view = await getShoppingListViewForApp("2026-11-30");',
    );
  });

  it("19장: 장보기 읽기 함수가 '리더십 확인 중'으로 남아 있지 않다", () => {
    expect(API_DOC).not.toContain("B-16 또는 B-17");
    // B-17이 끝나 체크 저장이 17장에 들어갔으므로 맨 끝 "아직 없는 것"에서 빠졌다.
    expect(sectionOf("## 20. 아직 없는 것")).not.toContain("| B-17 |");
  });
});

describe("B-17: docs/api.md에 체크 저장 함수와 서버 액션 사용법이 있다", () => {
  const section = sectionOf("## 17. 장보기 화면");

  it("함수 이름, 파일, 입력, 거절 사유", () => {
    for (const name of [
      "saveShoppingCheck({ weekStart, ingredientId, haveAtHome })",
      "data/shopping-list.ts",
      "domain/shopping-check.ts",
      "SaveShoppingCheckResult",
      "past_week",
      "no_confirmed_plan",
      "unknown_ingredient",
      "invalid_input",
    ]) {
      expect(section, name).toContain(name);
    }
  });

  it("서버 액션: unexpected와 revalidatePath 대상", () => {
    expect(section).toContain('reason: "unexpected"');
    expect(section).toContain('if (result.ok) revalidatePath("/shopping");');
    expect(section).not.toMatch(/^ {4}revalidatePath\("\/shopping"\);$/m);
  });
});

describe("docs/api.md 15장에 E2E 설정 바꾸기 준비 함수가 있다", () => {
  it("updateE2eSettings", () => {
    const section = sectionOf("## 15. E2E 준비물");
    expect(section).toContain("updateE2eSettings(patch)");
  });
});

describe("B-18: docs/api.md 18장에 레시피 함수의 이름, 입력, 출력, 예시와 서버 액션 사용법이 있다", () => {
  const section = sectionOf("## 18. 레시피 풀");

  it("함수 이름과 파일", () => {
    for (const name of [
      "getRecipeListView()",
      "getRecipeFormIngredients()",
      "getRecipeEditView(recipeId)",
      "addRecipe(input)",
      "updateRecipe(input)",
      "setRecipeActive({ recipeId, isActive })",
      "data/recipes.ts",
      "domain/recipe-input.ts",
      "domain/recipe-pool-view.ts",
    ]) {
      expect(section, name).toContain(name);
    }
  });

  it("오류 코드를 모두 적었다", async () => {
    const { RECIPE_ERROR_CODES } = await import("./recipe-input.ts");
    for (const code of RECIPE_ERROR_CODES) {
      expect(section, code).toContain(`\`${code}\``);
    }
    for (const reason of ["invalid_input", "not_found", "slot_locked"]) {
      expect(section, reason).toContain(reason);
    }
  });

  it("noAmount와 재료 줄 번호", () => {
    expect(section).toContain("noAmount: boolean");
    expect(section).toContain("line: number");
  });

  it("서버 액션: unexpected와 revalidatePath 대상", () => {
    expect(section).toContain('reason: "unexpected"');
    expect(section).toContain('revalidatePath("/recipes", "layout")');
    expect(section).toContain('revalidatePath("/")');
    expect(section).toContain('revalidatePath("/shopping")');
  });

  it("19장에서 B-18이 빠졌다", () => {
    expect(sectionOf("## 20. 아직 없는 것")).not.toContain("| B-18 |");
  });
});

describe("B-23: docs/api.md 19장에 상시 재고 함수의 이름, 입력, 출력, 예시와 서버 액션 사용법이 있다", () => {
  const section = sectionOf("## 19. 상시 재고 품목");

  it("함수 이름과 파일", () => {
    for (const name of [
      "getStapleSettingsView()",
      "setStapleIngredient({ ingredientId, isStaple })",
      "data/staples.ts",
      "domain/staple-settings.ts",
      "removable: boolean",
    ]) {
      expect(section, name).toContain(name);
    }
  });

  it("거절 사유", () => {
    for (const reason of [
      "not_removable",
      "unknown_ingredient",
      "invalid_input",
    ]) {
      expect(section, reason).toContain(`\`${reason}\``);
    }
  });

  it("서버 액션: unexpected와 revalidatePath 대상", () => {
    expect(section).toContain('reason: "unexpected"');
    expect(section).toContain('revalidatePath("/settings")');
    expect(section).toContain('revalidatePath("/shopping")');
  });

  it("20장에서 B-23이 빠졌다", () => {
    expect(sectionOf("## 20. 아직 없는 것")).not.toContain("| B-23 |");
  });
});
