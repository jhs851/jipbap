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
