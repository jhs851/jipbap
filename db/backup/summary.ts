/** 백업 한 벌을 사람이 읽는 몇 줄로 (만든 시각, 어느 DB, 마이그레이션 수, 주요 표의 행 수). 비밀 값은 없다. */
import type { BackupManifest } from "./backup-data.ts";

export function describeBackup(manifest: BackupManifest): string {
  const counts = manifest.rowCounts;
  const created = new Date(manifest.createdAt).toLocaleString("sv-SE", {
    timeZone: "Asia/Seoul",
  });
  return [
    `만든 시각(한국): ${created}, 어느 DB: ${manifest.source}, 마이그레이션 ${manifest.migrations.applied}개`,
    `레시피 ${counts.recipes}개, 재료 ${counts.ingredients}개, 식단 ${counts.weekly_plans}주(칸 ${counts.plan_items}개), 평가 ${counts.meal_ratings}개, 집에 있음 체크 ${counts.shopping_checks}개, 쿠팡 상품 ${counts.ingredient_coupang_products}개, 기억해 둔 일정 ${counts.remembered_meals}개`,
  ].join("\n");
}
