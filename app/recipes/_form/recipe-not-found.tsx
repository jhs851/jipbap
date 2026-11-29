import Link from "next/link";
import { PRIMARY_BUTTON } from "../../_components/button-class";
import { RECIPE_LIST_HREF } from "../recipe-href";

/** 없는 레시피의 수정 주소 (docs/design.md 4.5, 1.1). 빈 화면 모양: 가운데 정렬, 위아래 여백 32 */
export function RecipeNotFound() {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <h1 className="text-title">레시피를 찾을 수 없습니다</h1>
      <Link href={RECIPE_LIST_HREF} className={`${PRIMARY_BUTTON} mt-4 w-full`}>
        레시피 목록으로
      </Link>
    </div>
  );
}
