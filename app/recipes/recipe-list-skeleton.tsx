import { RECIPE_CARD_BOX } from "./recipe-card-box";

const BLOCK = "motion-safe:animate-skeleton bg-surface-muted";

/**
 * 레시피 목록을 불러오는 동안 (docs/design.md 4.2의 로딩). 제목 줄은 바로 보이고(page.tsx),
 * 묶음 제목 자리 1개와 카드 4장 자리가 로딩 뼈대다. 카드 자리는 실제 카드의 바깥 높이(66)와 같다 (1.5).
 */
export function RecipeListSkeleton() {
  return (
    <>
      <p role="status" className="sr-only">
        불러오는 중
      </p>
      <div aria-hidden="true">
        {/* 묶음 제목 줄: 위 24, 높이 24(heading 줄 높이), 아래 8 */}
        <div className="pt-6 pb-2">
          <div className={`h-6 rounded-control ${BLOCK}`} />
        </div>
        <div className="flex flex-col gap-2">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className={`${RECIPE_CARD_BOX} rounded-card border-transparent ${BLOCK}`}
            />
          ))}
        </div>
      </div>
    </>
  );
}
