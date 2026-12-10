import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listAppTableNames } from "../e2e/reset-database.ts";
import {
  authUsers,
  deletedAccounts,
  ingredientCoupangProducts,
  ingredients,
  mealRatings,
  recipes,
  settings,
} from "../schema.ts";
import { insertWeekPlan } from "../testing/insert-week-plan.ts";
import {
  createTestDatabase,
  type TestDatabase,
} from "../testing/test-database.ts";
import { seedTestOwner, TEST_OWNER } from "../testing/test-owner.ts";
import {
  BACKUP_TABLES,
  type Backup,
  defaultBackupFolder,
  exportBackup,
  readBackup,
  restoreBackup,
  writeBackup,
} from "./backup-data.ts";

// B-20 데이터 백업과 복원. 메모리 DB(PGlite, 운영과 같은 마이그레이션)로 내보내고, 바꾸고, 되돌려 본다.

let test: TestDatabase;
let dir: string;

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const DAY = ["소고기 안심 + 밥", BANANA_2, "연어 구이 + 밥"] as const;

beforeAll(async () => {
  test = await createTestDatabase();
  await seedTestOwner(test.db);
  dir = mkdtempSync(join(tmpdir(), "jipbap-backup-test-"));
  // 표마다 행이 있게 만든다: 확정 식단, 평가, 쿠팡 상품, 설정 값 바꿈
  await insertWeekPlan(test.db, {
    weekStart: "2026-11-30",
    status: "confirmed",
    days: {
      mon: DAY,
      tue: DAY,
      wed: ["제육볶음 + 밥", BANANA_2, "eat_out"],
      thu: DAY,
      fri: DAY,
      sat: DAY,
      sun: ["cheat", BANANA_2, "연어 구이 + 밥"],
    },
  });
  await test.db.update(settings).set({ dailyKcal: 1900 });
  const [pork] = await test.db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(eq(ingredients.name, "목살"));
  await test.db.insert(ingredientCoupangProducts).values({
    ingredientId: pork?.id ?? 0,
    url: "https://www.coupang.com/vp/products/1?itemId=2",
    unitAmount: 0.5,
    productName: "두부 300g", // 묶음 라 B3-55 (0044)
  });
});

afterAll(async () => {
  await test.close();
  rmSync(dir, { recursive: true, force: true });
});

/** 표마다 행을 정렬한 JSON (행 순서와 상관없이 비교). */
function normalized(backup: Backup) {
  return Object.fromEntries(
    Object.entries(backup.tables).map(([name, text]) => [
      name,
      (JSON.parse(text) as unknown[]).map((row) => JSON.stringify(row)).sort(),
    ]),
  );
}

describe("백업할 표", () => {
  it("db/schema.ts의 표를 모두 다룬다 (표가 늘면 BACKUP_TABLES에 더해야 한다)", () => {
    expect([...BACKUP_TABLES].sort()).toEqual(listAppTableNames().sort());
  });
});

describe("내보내기 → 바꾸기 → 복원", () => {
  it("복원하면 모든 표가 백업 때와 칸마다 같고, 자동 번호는 가장 큰 id 뒤에서 이어진다", async () => {
    const backup = await exportBackup(test.db, "test");
    expect(backup.manifest.rowCounts.plan_items).toBe(21);
    expect(backup.manifest.rowCounts.recipes).toBe(19);
    expect(backup.manifest.rowCounts.ingredient_coupang_products).toBe(1);
    expect(backup.manifest.migrations.applied).toBeGreaterThan(10);

    // 바꾼다: 레시피 하나 더, 식단 지움, 설정 바꿈, 평가 하나
    const [plan] = await test.db
      .execute<{ id: number }>(sql`select id from weekly_plans limit 1`)
      .then((result) => result.rows);
    await test.db.insert(mealRatings).values({
      planId: plan?.id ?? 0,
      date: "2026-11-30",
      slot: "lunch",
      recipeId:
        (await test.db.select({ id: recipes.id }).from(recipes))[0]?.id ?? 0,
      rating: "again",
    });
    await test.db.insert(recipes).values({
      userId: TEST_OWNER,
      name: "복원 뒤 사라질 레시피",
      meal: "snack",
      kcal: 100,
      proteinG: 10,
    });
    await test.db.execute(sql`delete from weekly_plans`);
    await test.db.update(settings).set({ dailyKcal: 2500 });

    const restored = await restoreBackup(test.db, backup);
    expect(restored.rowCounts).toEqual(backup.manifest.rowCounts);
    expect(normalized(await exportBackup(test.db, "test"))).toEqual(
      normalized(backup),
    );

    // 소수(0.5), 배열(pack_size), 시각, 참거짓도 그대로다
    const [egg] = await test.db
      .select({ packSize: ingredients.packSize })
      .from(ingredients)
      .where(eq(ingredients.name, "계란"));
    expect(egg?.packSize).toEqual([10, 15]);
    const [product] = await test.db.select().from(ingredientCoupangProducts);
    expect(product?.unitAmount).toBe(0.5);
    expect(product?.productName).toBe("두부 300g");

    const maxId = Math.max(
      ...(await test.db.select({ id: recipes.id }).from(recipes)).map(
        (row) => row.id,
      ),
    );
    const [added] = await test.db
      .insert(recipes)
      .values({
        userId: TEST_OWNER,
        name: "복원 뒤 새 레시피",
        meal: "snack",
        kcal: 100,
        proteinG: 10,
      })
      .returning({ id: recipes.id });
    expect(added?.id).toBe(maxId + 1);
  });

  it("마이그레이션 상태가 다른 백업은 복원하지 않고 아무것도 바꾸지 않는다", async () => {
    const backup = await exportBackup(test.db, "test");
    const before = normalized(backup);
    const other: Backup = {
      ...backup,
      manifest: {
        ...backup.manifest,
        migrations: {
          applied: backup.manifest.migrations.applied - 1,
          lastHash: "x",
        },
      },
      tables: { ...backup.tables, recipes: "[]" },
    };
    await expect(restoreBackup(test.db, other)).rejects.toThrow(
      /마이그레이션 상태가 백업과 다릅니다/,
    );
    expect(normalized(await exportBackup(test.db, "test"))).toEqual(before);
  });

  it("넣다가 실패하면(행 수가 다름) 되돌려서 지금 데이터가 그대로다", async () => {
    const backup = await exportBackup(test.db, "test");
    const before = normalized(backup);
    const broken: Backup = {
      ...backup,
      manifest: {
        ...backup.manifest,
        rowCounts: { ...backup.manifest.rowCounts, recipes: 999 },
      },
    };
    await expect(restoreBackup(test.db, broken)).rejects.toThrow(
      /복원한 행 수가 다릅니다/,
    );
    expect(normalized(await exportBackup(test.db, "test"))).toEqual(before);
  });
});

describe("B3-15: 지운 계정은 복원 뒤에도 지워져 있다 (처리방침, 설계 6장)", () => {
  it("백업 뒤에 지운 계정은 복원이 끝나기 전에 다시 지워지고, 지운 번호 표는 백업의 줄과 지금 줄을 모두 남긴다", async () => {
    // 백업 전에 지운 계정 하나(번호만 남음), 백업에 들어갈 계정 하나
    await test.db.insert(deletedAccounts).values({ userId: "gone-before" });
    await test.db.insert(authUsers).values({
      id: "gone-after",
      name: "지울 사람",
      email: "gone@example.com",
    });
    const backup = await exportBackup(test.db, "test");
    expect(backup.manifest.rowCounts.deleted_accounts).toBe(1);

    // 백업 뒤에 그 계정을 지운다 (data/account-deletion.ts가 하는 일)
    await test.db.insert(deletedAccounts).values({ userId: "gone-after" });
    await test.db.delete(authUsers).where(eq(authUsers.id, "gone-after"));

    const restored = await restoreBackup(test.db, backup);
    expect(restored.reDeletedAccounts).toBe(1);
    expect(
      await test.db
        .select()
        .from(authUsers)
        .where(eq(authUsers.id, "gone-after")),
    ).toEqual([]);
    expect(
      (await test.db.select().from(deletedAccounts))
        .map((row) => row.userId)
        .sort(),
    ).toEqual(["gone-after", "gone-before"]);
    // 다른 계정(TEST_OWNER)의 데이터는 그대로다
    expect(
      (
        await test.db
          .select()
          .from(authUsers)
          .where(eq(authUsers.id, TEST_OWNER))
      ).length,
    ).toBe(1);
    expect(restored.rowCounts.recipes).toBe(backup.manifest.rowCounts.recipes);
    await test.db.delete(deletedAccounts);
  });
});

describe("파일", () => {
  it("폴더(0700)에 manifest.json과 표마다 파일(0600)을 쓰고, 다시 읽으면 같다", async () => {
    const backup = await exportBackup(test.db, "dev");
    const folder = join(dir, "dev-1");
    writeBackup(folder, backup);
    expect(statSync(folder).mode & 0o777).toBe(0o700);
    expect(statSync(join(folder, "recipes.json")).mode & 0o777).toBe(0o600);
    expect(statSync(join(folder, "manifest.json")).mode & 0o777).toBe(0o600);
    expect(readBackup(folder)).toEqual(backup);
  });

  it("파일의 행 수가 manifest와 다르면(잘리거나 바뀐 파일) 읽지 않는다", async () => {
    const folder = join(dir, "dev-2");
    writeBackup(folder, await exportBackup(test.db, "dev"));
    writeFileSync(join(folder, "recipes.json"), "[]");
    expect(() => readBackup(folder)).toThrow(/manifest와 다릅니다/);
  });

  it("기본 폴더는 JIPBAP_BACKUP_DIR(없으면 ~/jipbap-backups) 아래 <이름>-<한국 시각>이다", () => {
    const now = new Date("2026-12-06T07:05:09Z");
    expect(
      defaultBackupFolder("prod", now, { JIPBAP_BACKUP_DIR: "/tmp/b" }),
    ).toBe("/tmp/b/prod-2026-12-06_160509");
    expect(defaultBackupFolder("dev", now, {})).toMatch(
      /\/jipbap-backups\/dev-2026-12-06_160509$/,
    );
  });
});
