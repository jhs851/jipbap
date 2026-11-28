import { asc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ingredients } from "../schema.ts";
import {
  createTestDatabase,
  type TestDatabase,
} from "../testing/test-database.ts";
import { seedDatabase } from "./seed-database.ts";

// 메모리 DB(PGlite)에 마이그레이션을 적용하고 시드를 "두 번" 넣은 뒤 DB에서 읽어 검사한다.
// 기대값은 SPEC 4장과 docs/tickets.md B-03의 인수 조건에서 직접 옮겨 적었다.
// (시드 파일의 값을 가져다 비교하지 않는다. 같은 오타가 양쪽에 들어가는 것을 막으려는 것이다.)
let test: TestDatabase;
let firstRun: Awaited<ReturnType<typeof seedDatabase>>;
let secondRun: Awaited<ReturnType<typeof seedDatabase>>;

beforeAll(async () => {
  test = await createTestDatabase();
  firstRun = await seedDatabase(test.db);
  secondRun = await seedDatabase(test.db);
});

afterAll(async () => {
  await test.close();
});

function allIngredients() {
  return test.db.select().from(ingredients).orderBy(asc(ingredients.id));
}

describe("B-03 재료 시드", () => {
  it("1번: SPEC 4장의 재료 22개와 소금·후추가 한 행씩, 합계 23행이다", async () => {
    const names = (await allIngredients()).map((row) => row.name);

    expect(names).toHaveLength(23);
    expect([...names].sort()).toEqual(
      [
        "등심",
        "안심",
        "목살",
        "손질 오징어",
        "차돌박이",
        "두부",
        "새우",
        "연어",
        "대구(또는 광어)",
        "닭가슴살",
        "계란",
        "단백질 파우더",
        "현미밥",
        "바나나",
        "사과",
        "김치",
        "양파",
        "다진마늘",
        "마늘",
        "고추장",
        "숙주",
        "올리브유",
        "소금·후추",
      ].sort(),
    );
  });

  it("2번: 상시 재고는 정확히 6개이고 양파와 마늘은 아니다 (Q9)", async () => {
    const rows = await allIngredients();
    const staples = rows.filter((row) => row.isStaple).map((row) => row.name);

    expect(staples.sort()).toEqual(
      [
        "김치",
        "다진마늘",
        "단백질 파우더",
        "고추장",
        "올리브유",
        "소금·후추",
      ].sort(),
    );
    expect(rows.find((row) => row.name === "양파")?.isStaple).toBe(false);
    expect(rows.find((row) => row.name === "마늘")?.isStaple).toBe(false);
  });

  it("3번: 카테고리 (S6: 바나나·사과는 탄수화물)", async () => {
    const rows = await allIngredients();
    const namesIn = (category: string) =>
      rows
        .filter((row) => row.category === category)
        .map((row) => row.name)
        .sort();

    expect(namesIn("protein")).toEqual(
      [
        "등심",
        "안심",
        "목살",
        "손질 오징어",
        "차돌박이",
        "새우",
        "연어",
        "대구(또는 광어)",
        "닭가슴살",
        "계란",
        "두부",
        "단백질 파우더",
      ].sort(),
    );
    expect(namesIn("carb")).toEqual(["현미밥", "바나나", "사과"].sort());
    expect(namesIn("veg_seasoning")).toEqual(
      [
        "김치",
        "양파",
        "다진마늘",
        "마늘",
        "고추장",
        "숙주",
        "올리브유",
        "소금·후추",
      ].sort(),
    );
  });

  it("4번: 단위 (Q9: 양파는 개, 마늘은 쪽)", async () => {
    const rows = await allIngredients();
    const unitOf = Object.fromEntries(rows.map((row) => [row.name, row.unit]));

    expect(unitOf).toEqual({
      등심: "g",
      안심: "g",
      목살: "g",
      "손질 오징어": "g",
      차돌박이: "g",
      새우: "g",
      연어: "g",
      "대구(또는 광어)": "g",
      닭가슴살: "g",
      계란: "개",
      두부: "모",
      숙주: "봉",
      "단백질 파우더": "스쿱",
      현미밥: "개",
      바나나: "개",
      사과: "개",
      양파: "개",
      마늘: "쪽",
      // SPEC이 분량을 정하지 않은 5개는 단위도 없다. 지어내지 않는다.
      김치: null,
      다진마늘: null,
      고추장: null,
      올리브유: null,
      소금·후추: null,
    });
  });

  it("5번: 목살의 쿠팡 검색어만 '돼지 목살 구이용'이고 나머지는 재료 이름이다 (Q10)", async () => {
    const rows = await allIngredients();

    for (const row of rows) {
      expect(row.coupangQuery, row.name).toBe(
        row.name === "목살" ? "돼지 목살 구이용" : row.name,
      );
    }
  });

  it("6번: 두 번 실행해도 재료가 중복으로 생기지 않는다", async () => {
    expect(firstRun.ingredientsAdded).toBe(23);
    expect(secondRun.ingredientsAdded).toBe(0);
    expect(await allIngredients()).toHaveLength(23);
  });

  it("구매 단위: 계란은 10구·15구 판, 두부는 모 단위, 현미밥은 개수이고 나머지는 없다 (SPEC 5장-4)", async () => {
    const rows = await allIngredients();
    const withPack = Object.fromEntries(
      rows
        .filter((row) => row.packSize !== null)
        .map((row) => [row.name, row.packSize]),
    );

    expect(withPack).toEqual({ 계란: [10, 15], 두부: [1], 현미밥: [1] });
  });

  it("다시 실행해도 앱에서 고친 값은 되돌아가지 않는다 (없는 것만 넣는다)", async () => {
    await test.db
      .update(ingredients)
      .set({ coupangQuery: "소고기 등심 구이용" })
      .where(eq(ingredients.name, "등심"));

    await seedDatabase(test.db);

    const [row] = await test.db
      .select()
      .from(ingredients)
      .where(eq(ingredients.name, "등심"));
    expect(row?.coupangQuery).toBe("소고기 등심 구이용");
    await test.db
      .update(ingredients)
      .set({ coupangQuery: "등심" })
      .where(eq(ingredients.name, "등심"));
  });
});
