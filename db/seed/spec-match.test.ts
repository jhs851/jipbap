import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Slot } from "../../domain/recipe.ts";
import { SEED_INGREDIENTS } from "./ingredients.ts";
import { SEED_RECIPES } from "./recipes.ts";

/**
 * 시드가 SPEC 4장의 표와 한 글자도 다르지 않은지 SPEC.md를 직접 읽어 비교한다.
 * (B-04 2번·3번: "SPEC 4장 표와 하나도 다르지 않다". 값을 바꾸거나 레시피를 지어내지 않았다는 확인이다.)
 *
 * 시드는 "처음 넣는 값"이다. SPEC 4장의 표를 고치면 이 테스트가 실패하고, 그때 시드도 함께 고친다.
 * SPEC이 분량을 적지 않은 재료에는 SPEC 4장 "분량이 적히지 않은 재료"의 규칙을 적용한다.
 */
const SPEC = readFileSync(resolve(process.cwd(), "SPEC.md"), "utf8");

const HEADINGS: Record<Slot, string> = {
  lunch: "### 점심",
  dinner: "### 저녁",
  snack: "### 간식",
};

type SpecRecipe = {
  name: string;
  kcal: number;
  proteinG: number;
  ingredients: { name: string; amount: number | null; unit: string | null }[];
};

/** "675 (500)" → 675, "55 g (52)" → 55. 괄호 밖의 첫 숫자가 값이다. */
function firstNumber(cell: string): number {
  const match = cell.match(/^\s*(\d+)/);
  if (match === null) throw new Error(`숫자를 읽지 못했다: "${cell}"`);
  return Number(match[1]);
}

function parseIngredient(token: string): SpecRecipe["ingredients"][number] {
  // "단백질 파우더 2스쿱(물)"의 (물)은 재료가 아니다.
  const text = token.trim().replace(/\(물\)$/, "");

  const half = text.match(/^(.+) 반 모$/);
  if (half?.[1] !== undefined) {
    return { name: half[1], amount: 0.5, unit: "모" };
  }
  const measured = text.match(/^(.+) (\d+)(g|모|봉|스쿱)?$/);
  if (measured?.[1] !== undefined) {
    const amount = Number(measured[2]);
    const unit = measured[3] ?? "개";
    // 현미밥 130g은 즉석 현미밥 1개다 (B-03 4번).
    if (measured[1] === "현미밥" && amount === 130 && unit === "g") {
      return { name: "현미밥", amount: 1, unit: "개" };
    }
    return { name: measured[1], amount, unit };
  }
  // 분량이 적히지 않은 재료 (SPEC 4장, Q9)
  if (text === "양파") return { name: text, amount: 1, unit: "개" };
  if (text === "마늘") return { name: text, amount: 10, unit: "쪽" };
  return { name: text, amount: null, unit: null };
}

function parseSection(slot: Slot): SpecRecipe[] {
  const chapter = SPEC.slice(
    SPEC.indexOf("## 4. 레시피 풀"),
    SPEC.indexOf("## 5. 장보기"),
  );
  const start = chapter.indexOf(HEADINGS[slot]);
  const rest = chapter.slice(start + HEADINGS[slot].length);
  const end = rest.indexOf("\n### ");
  const section = end === -1 ? rest : rest.slice(0, end);

  return section
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .slice(2) // 표의 제목 줄과 구분 줄
    .map((line) => {
      const [name, ingredientCell, kcal, protein] = line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim());
      if (
        name === undefined ||
        ingredientCell === undefined ||
        kcal === undefined ||
        protein === undefined
      ) {
        throw new Error(`표의 줄을 읽지 못했다: ${line}`);
      }
      return {
        name,
        kcal: firstNumber(kcal),
        proteinG: firstNumber(protein),
        ingredients: ingredientCell.split(", ").map(parseIngredient),
      };
    });
}

describe("시드와 SPEC 4장 표의 대조 (B-04 2번·3번)", () => {
  it("SPEC 4장에서 점심 8개, 저녁 7개, 간식 4개를 읽는다 (읽기 자체가 맞는지)", () => {
    expect(parseSection("lunch")).toHaveLength(8);
    expect(parseSection("dinner")).toHaveLength(7);
    expect(parseSection("snack")).toHaveLength(4);
    // 저녁은 괄호 밖 값을 읽는다.
    expect(parseSection("dinner")[0]).toMatchObject({
      name: "연어 구이 + 밥",
      kcal: 675,
      proteinG: 55,
    });
  });

  it.each(["lunch", "dinner", "snack"] as const)(
    "%s: 이름, 칼로리, 단백질, 재료와 분량이 SPEC의 표와 순서까지 같다",
    (slot) => {
      const fromSeed = SEED_RECIPES.filter(
        (recipe) => recipe.slot === slot,
      ).map((recipe) => ({
        name: recipe.name,
        kcal: recipe.kcal,
        proteinG: recipe.proteinG,
        ingredients: recipe.ingredients.map(({ name, amount }) => ({
          name,
          amount,
        })),
      }));
      const fromSpec = parseSection(slot).map((recipe) => ({
        ...recipe,
        ingredients: recipe.ingredients.map(({ name, amount }) => ({
          name,
          amount,
        })),
      }));

      expect(fromSeed).toEqual(fromSpec);
    },
  );

  it("SPEC 4장의 재료는 전부 재료 시드에 있고 단위도 SPEC에 적힌 것과 같다", () => {
    const unitByName = new Map(
      SEED_INGREDIENTS.map((ingredient) => [ingredient.name, ingredient.unit]),
    );
    const used = (["lunch", "dinner", "snack"] as const)
      .flatMap(parseSection)
      .flatMap((recipe) => recipe.ingredients);

    for (const item of used) {
      expect(unitByName.has(item.name), item.name).toBe(true);
      expect(unitByName.get(item.name), item.name).toBe(item.unit);
    }
  });

  it("재료 시드는 SPEC 4장에 쓰인 재료 22개에 소금·후추만 더한 것이다 (재료를 지어내지 않는다)", () => {
    const used = new Set(
      (["lunch", "dinner", "snack"] as const)
        .flatMap(parseSection)
        .flatMap((recipe) => recipe.ingredients.map((item) => item.name)),
    );

    expect(used.size).toBe(22);
    expect(
      SEED_INGREDIENTS.map((ingredient) => ingredient.name).sort(),
    ).toEqual([...used, "소금·후추"].sort());
  });

  it("시드 안에서 분량이 없는 연결은 단위가 없는 재료에만 있다 (DB가 테이블을 넘어 검사하지 못하는 짝)", () => {
    const unitByName = new Map(
      SEED_INGREDIENTS.map((ingredient) => [ingredient.name, ingredient.unit]),
    );

    for (const recipe of SEED_RECIPES) {
      for (const item of recipe.ingredients) {
        const label = `${recipe.slot}/${recipe.name}의 ${item.name}`;
        expect(item.amount === null, label).toBe(
          unitByName.get(item.name) === null,
        );
      }
    }
  });
});
