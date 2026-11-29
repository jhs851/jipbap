"use client";

import { ChevronLeft } from "lucide-react";
import { useLeaveToList } from "./use-leave-to-list";

interface RecipeFormHeaderProps {
  title: string;
  /** 뒤로 가기 버튼을 눌렀을 때. 없으면 바로 목록으로 돌아간다 (불러오는 중) */
  onBack?: () => void;
}

/**
 * 폼 맨 위 (docs/design.md 4.3의 1번): 뒤로 가기 글자 버튼 "‹ 레시피"(누르는 영역 44) → 제목(title-lg).
 * 화살표는 14px이고 글자와 사이 4 (1.5).
 */
export function RecipeFormHeader({ title, onBack }: RecipeFormHeaderProps) {
  const leaveToList = useLeaveToList();

  return (
    <div>
      <button
        type="button"
        className="pressable flex h-11 items-center gap-1 text-ink-muted text-label"
        onClick={onBack ?? leaveToList}
      >
        <ChevronLeft aria-hidden="true" className="size-3.5" />
        레시피
      </button>
      <h1 className="pb-2 text-title-lg">{title}</h1>
    </div>
  );
}
