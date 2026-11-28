import { ArrowDown, ArrowUp, Check } from "lucide-react";
import type { DayStatusKind } from "./day-status";

interface DayStatusMarkProps {
  /** none: 식단이 없는 날, loading: 불러오는 중 */
  kind: DayStatusKind | "none" | "loading";
  /** 고른 날의 칸이면 on-accent 한 색이 된다 (docs/design.md 1.8) */
  isSelected: boolean;
}

const KIND_COLOR: Record<DayStatusKind | "none", string> = {
  met: "text-ok",
  kcal_low: "text-warn",
  kcal_high: "text-warn",
  protein_low: "text-warn",
  kcal_low_protein_low: "text-warn",
  kcal_high_protein_low: "text-warn",
  excluded: "text-ink-muted",
  none: "text-ink-muted",
};

/** 요일 칸의 상태 표시 (docs/design.md 1.8의 둘째 열). 색을 빼도 모양과 글자로 구분된다 */
export function DayStatusMark({ kind, isSelected }: DayStatusMarkProps) {
  if (kind === "loading") {
    return (
      <span className="block h-4 w-6 motion-safe:animate-skeleton bg-surface-muted" />
    );
  }

  const color = isSelected ? "text-on-accent" : KIND_COLOR[kind];

  return (
    <span
      className={`flex h-4 items-center font-bold text-micro ${color}`}
      aria-hidden="true"
    >
      {kind === "met" && <Check className="size-3.5" />}
      {kind === "kcal_low" && (
        <>
          칼<ArrowDown className="size-3" />
        </>
      )}
      {kind === "kcal_high" && (
        <>
          칼<ArrowUp className="size-3" />
        </>
      )}
      {kind === "protein_low" && (
        <>
          단<ArrowDown className="size-3" />
        </>
      )}
      {(kind === "kcal_low_protein_low" || kind === "kcal_high_protein_low") &&
        "칼단"}
      {kind === "excluded" && "제외"}
      {kind === "none" && "–"}
    </span>
  );
}
