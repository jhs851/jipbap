/**
 * 시드 넣기. `pnpm db:seed`로 실행한다. 먼저 `pnpm db:migrate`가 되어 있어야 한다.
 *
 * 재료 23개, 레시피 19개, 설정 기본값을 넣는다. 여러 번 실행해도 중복이 생기지 않는다 (db/seed/seed-database.ts).
 * 세션 모드 풀러(DATABASE_URL_SESSION)로 접속한다.
 */
import { count } from "drizzle-orm";
import { connect } from "./client.ts";
import { runScript } from "./run-script.ts";
import { ingredients, recipes } from "./schema.ts";
import { seedDatabase } from "./seed/seed-database.ts";

await runScript("시드", async () => {
  const { db, close } = connect("DATABASE_URL_SESSION");
  try {
    const result = await seedDatabase(db);
    const [ingredientCount] = await db
      .select({ value: count() })
      .from(ingredients);
    const [recipeCount] = await db.select({ value: count() }).from(recipes);
    console.log(
      `[성공] 시드: 새로 넣은 재료 ${result.ingredientsAdded}개, 레시피 ${result.recipesAdded}개, ` +
        `설정 기본값 ${result.settingsAdded ? "넣음" : "이미 있음"}. ` +
        `지금 DB에는 재료 ${ingredientCount?.value}개, 레시피 ${recipeCount?.value}개가 있습니다.`,
    );
  } finally {
    await close();
  }
});
