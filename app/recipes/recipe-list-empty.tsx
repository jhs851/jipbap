import Link from "next/link";
import { PRIMARY_BUTTON } from "../_components/button-class";
import { NEW_RECIPE_HREF } from "./recipe-href";

/** 레시피가 하나도 없을 때 (docs/design.md 4.2의 빈 목록). 빈 화면 모양: 가운데 정렬, 위아래 여백 32 */
export function RecipeListEmpty() {
  return (
    <div className="flex flex-col items-center gap-2 py-8 text-center">
      <h2 className="text-title">레시피가 없습니다</h2>
      <p className="text-body text-ink-muted">
        레시피를 추가해야 식단을 짤 수 있습니다.
      </p>
      <Link href={NEW_RECIPE_HREF} className={`${PRIMARY_BUTTON} mt-4 w-full`}>
        레시피 추가
      </Link>
    </div>
  );
}
