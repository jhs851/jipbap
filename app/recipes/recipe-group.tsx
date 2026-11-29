import type { RecipeSlotGroup } from "@/domain/recipe-pool-view";
import { SLOT_LABELS } from "../(plan)/plan-format";
import { RecipeListCard } from "./recipe-list-card";

interface RecipeGroupProps {
  group: RecipeSlotGroup;
}

/**
 * 슬롯 묶음 하나 (docs/design.md 4.1의 2·3번, 4.2). 제목 줄: 왼쪽 슬롯 이름(heading), 오른쪽 `활성 7 / 전체 8`.
 * 묶음 제목 위 24, 아래 8, 카드 사이 8 (1.5). 비어 있으면 카드 자리에 글자 한 줄.
 */
export function RecipeGroup({ group }: RecipeGroupProps) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-2 pt-6 pb-2">
        <h2 className="text-heading">{SLOT_LABELS[group.slot]}</h2>
        <p className="text-caption text-ink-muted tabular-nums">
          활성 {group.activeCount} / 전체 {group.totalCount}
        </p>
      </div>
      {group.recipes.length === 0 ? (
        <p className="text-caption text-ink-muted">
          이 끼니의 레시피가 없습니다.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {group.recipes.map((recipe) => (
            <RecipeListCard key={recipe.id} recipe={recipe} />
          ))}
        </ul>
      )}
    </section>
  );
}
