import { Check, Info, LoaderCircle } from "lucide-react";
import type { SwapCandidateView } from "@/domain/week-plan-view";
import { formatNutrition } from "./plan-format";

interface SwapCandidateRowProps {
  candidate: SwapCandidateView;
  /** 지금 "기준 벗어남"인 날이면 줄마다 넣은 뒤의 판정 줄을 보인다 (2.6 기준 벗어남인 날의 교체 1번) */
  showsVerdict: boolean;
  /** 이 줄을 눌러 저장하는 중 */
  isSaving: boolean;
  /** 다른 줄을 저장하는 중이라 누를 수 없음 */
  disabled: boolean;
  onSelect: () => void;
}

/**
 * 교체 시트의 후보 한 줄 (docs/design.md 2.6). 줄 폭 전체가 누르는 영역이고, 시트 가장자리에 닿아 포커스 테두리는 안쪽이다 (1.7).
 * 이름(body 600) → 칼로리 줄 → (기준 벗어남인 날) 판정 줄 → (간식이 함께 바뀌면) 간식 줄.
 * 저장하는 동안 오른쪽에 돌아가는 표시가 나온다.
 */
export function SwapCandidateRow({
  candidate,
  showsVerdict,
  isSaving,
  disabled,
  onSelect,
}: SwapCandidateRowProps) {
  const { recipe, snackChange, staysMissed } = candidate;
  return (
    <li className="border-line border-b">
      <button
        type="button"
        className="pressable focus-inset flex w-full items-center gap-2 px-4 py-3 text-left"
        disabled={disabled || isSaving}
        aria-busy={isSaving}
        onClick={onSelect}
      >
        <span className="flex flex-1 flex-col">
          {/* 스크린리더가 줄마다 끊어 읽게 쉼표를 넣는다: "소고기 등심 + 밥, 720 kcal · 단백질 60 g, 넣어도 기준 벗어남" (2.6) */}
          <span className="font-semibold text-body">
            {recipe.name}
            <span className="sr-only">, </span>
          </span>
          <span className="text-caption text-ink-muted tabular-nums">
            {formatNutrition(recipe.kcal, recipe.proteinG)}
            {(showsVerdict || snackChange !== null) && (
              <span className="sr-only">, </span>
            )}
          </span>
          {showsVerdict && (
            <span
              className={`flex items-center gap-1 font-bold text-caption ${
                staysMissed ? "text-warn" : "text-ok"
              }`}
            >
              {staysMissed ? (
                <span aria-hidden="true">!</span>
              ) : (
                <Check aria-hidden="true" className="size-3.5" />
              )}
              {staysMissed ? "넣어도 기준 벗어남" : "넣으면 기준 충족"}
              {snackChange !== null && <span className="sr-only">, </span>}
            </span>
          )}
          {snackChange !== null && (
            <span className="flex items-start gap-2 text-caption text-warn">
              <span className="flex h-5 shrink-0 items-center">
                <Info aria-hidden="true" className="size-4" />
              </span>
              <span>간식도 함께 바뀜 → {snackChange.to.name}</span>
            </span>
          )}
        </span>
        {isSaving && (
          <LoaderCircle
            aria-hidden="true"
            className="size-4 shrink-0 motion-safe:animate-spin"
          />
        )}
      </button>
    </li>
  );
}
