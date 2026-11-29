import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { RecipeListItem } from "@/domain/recipe-pool-view";
import { RECIPE_CARD_BOX } from "./recipe-card-box";
import { formatRecipeLine } from "./recipe-format";
import { editRecipeHref } from "./recipe-href";

interface RecipeListCardProps {
  recipe: RecipeListItem;
}

/**
 * 목록의 레시피 카드 (docs/design.md 4.1의 3·4번). 카드 전체가 수정 폼으로 가는 링크다.
 * 비활성 레시피는 이름이 ink-muted가 되고 이름 옆에 "비활성" 알약 표시가 붙는다 (색만으로 구분하지 않는다).
 * 스크린리더 이름은 "{이름} 수정"이고(보이는 이름 + 숨긴 "수정"), 비활성 표시와 아랫줄은 이름에서 빼고 설명으로 읽힌다.
 * aria-label을 쓰지 않는 이유: 보이는 글자가 이름에 다 들어 있지 않으면 WCAG 2.5.3(Label in Name)에 걸린다.
 */
export function RecipeListCard({ recipe }: RecipeListCardProps) {
  const badgeId = `recipe-${recipe.id}-badge`;
  const metaId = `recipe-${recipe.id}-meta`;

  return (
    <li>
      <Link
        href={editRecipeHref(recipe.id)}
        aria-describedby={recipe.isActive ? metaId : `${badgeId} ${metaId}`}
        className={`${RECIPE_CARD_BOX} pressable flex items-center gap-2 rounded-card border-line bg-surface px-4`}
      >
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2">
            <span
              className={`font-semibold text-body ${recipe.isActive ? "" : "text-ink-muted"}`}
            >
              {recipe.name}
              <span className="sr-only"> 수정</span>
            </span>
            {!recipe.isActive && (
              <span
                id={badgeId}
                aria-hidden="true"
                className="rounded-full border border-line-strong px-2 text-ink-muted text-micro"
              >
                비활성
              </span>
            )}
          </p>
          <p
            id={metaId}
            aria-hidden="true"
            className="text-caption text-ink-muted tabular-nums"
          >
            {formatRecipeLine(recipe)}
          </p>
        </div>
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-ink-muted"
        />
      </Link>
    </li>
  );
}
