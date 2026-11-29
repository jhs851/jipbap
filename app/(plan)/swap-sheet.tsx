"use client";

import { Drawer } from "@base-ui/react/drawer";
import { Info, X } from "lucide-react";
import { useState } from "react";
import type { DayView, MealView } from "@/domain/week-plan-view";
import { AlertLine } from "./alert-line";
import { formatDayShort, SLOT_LABELS } from "./plan-format";
import type { PlanNotice } from "./plan-notice";
import { SwapCandidateRow } from "./swap-candidate-row";
import { SwapSheetEmpty } from "./swap-sheet-empty";

type RecipeMeal = Extract<MealView, { kind: "recipe" }>;

interface SwapSheetProps {
  /** 시트를 연 칸. null이면 닫혀 있다 */
  meal: RecipeMeal | null;
  /** 그 칸이 있는 날 (지금 판정으로 시트의 표시가 달라진다) */
  day: DayView | null;
  /** 저장 중인 후보의 레시피 id */
  savingRecipeId: number | null;
  /** 시트 안, "지금 메뉴" 줄 아래에 보일 거절·실패 문구 */
  notice: PlanNotice | null;
  onSelect: (recipeId: number) => void;
  onClose: () => void;
}

/**
 * 끼니 교체 바텀 시트 (docs/design.md 1.10, 2.6). 후보는 식단과 함께 받아 두어서 열 때 서버를 기다리지 않는다.
 * 닫는 방법: 닫기 버튼, 바깥 누르기, 아래로 밀기, Esc, 브라우저 뒤로 가기(열림 상태가 주소에 있다).
 * 저장하는 동안에는 닫히지 않는다. 결과(실패 문구)를 보여 줄 자리가 사라지지 않게 하려는 것이다.
 */
export function SwapSheet({
  meal,
  day,
  savingRecipeId,
  notice,
  onSelect,
  onClose,
}: SwapSheetProps) {
  // 닫히는 동안(200ms) 내용이 비지 않게 마지막으로 연 칸을 붙들어 둔다
  const [shown, setShown] = useState({ meal, day });
  if (meal !== null && (meal !== shown.meal || day !== shown.day)) {
    setShown({ meal, day });
  }
  const isOpen = meal !== null && day !== null;
  const isSaving = savingRecipeId !== null;
  const shownMeal = meal ?? shown.meal;
  const shownDay = day ?? shown.day;
  const isMissedDay = shownDay?.verdict.status === "missed";
  const candidates = shownMeal?.swapCandidates ?? [];
  const allStayMissed =
    isMissedDay &&
    candidates.length > 0 &&
    candidates.every((candidate) => candidate.staysMissed);

  return (
    <Drawer.Root
      open={isOpen}
      onOpenChange={(nextOpen, details) => {
        if (nextOpen) return;
        if (isSaving) {
          details.cancel();
          return;
        }
        onClose();
      }}
    >
      <Drawer.Portal>
        <Drawer.Backdrop className="scrim-motion fixed inset-0 bg-scrim data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Drawer.Viewport className="fixed inset-0 flex items-end justify-center">
          <Drawer.Popup className="sheet-motion flex max-h-4/5 w-full max-w-column flex-col rounded-t-card bg-surface text-ink data-ending-style:translate-y-full data-starting-style:translate-y-full">
            {shownMeal !== null && shownDay !== null && (
              <>
                {/* 손잡이 막대 36 × 4 */}
                <div className="flex shrink-0 justify-center pt-4">
                  <span
                    aria-hidden="true"
                    className="h-1 w-9 rounded-full bg-line-strong"
                  />
                </div>
                <div className="mt-2 flex h-11 shrink-0 items-center justify-between gap-2 pr-1 pl-4">
                  <Drawer.Title className="text-title">
                    {SLOT_LABELS[shownMeal.slot]} 교체
                  </Drawer.Title>
                  <Drawer.Close
                    aria-label="닫기"
                    className="pressable flex size-11 items-center justify-center"
                  >
                    <X aria-hidden="true" className="size-5" />
                  </Drawer.Close>
                </div>
                <Drawer.Content className="flex min-h-0 flex-col overflow-y-auto overscroll-contain pb-safe-area">
                  <Drawer.Description className="px-4 text-caption text-ink-muted tabular-nums">
                    {formatDayShort(shownDay.date)} · 지금 메뉴:{" "}
                    {shownMeal.recipe.name}
                  </Drawer.Description>
                  {notice !== null && (
                    <div className="mt-2 px-4">
                      <AlertLine tone={notice.tone}>{notice.text}</AlertLine>
                    </div>
                  )}
                  {allStayMissed && (
                    <p className="mx-4 mt-3 flex items-start gap-2 rounded-control bg-surface-muted p-3 text-caption text-ink-muted">
                      <span className="flex h-5 shrink-0 items-center">
                        <Info aria-hidden="true" className="size-4" />
                      </span>
                      이 날은 어떤 메뉴로 바꿔도 하루 기준을 맞출 수 없습니다.
                      지금보다 기준에서 멀어지지 않는 메뉴만 나옵니다.
                    </p>
                  )}
                  {candidates.length === 0 ? (
                    <SwapSheetEmpty isMissedDay={isMissedDay} />
                  ) : (
                    <>
                      <ul className="mt-3 border-line border-t">
                        {candidates.map((candidate) => (
                          <SwapCandidateRow
                            key={candidate.recipe.id}
                            candidate={candidate}
                            showsVerdict={isMissedDay}
                            isSaving={savingRecipeId === candidate.recipe.id}
                            disabled={isSaving}
                            onSelect={() => onSelect(candidate.recipe.id)}
                          />
                        ))}
                      </ul>
                      <p className="px-4 pt-3 pb-4 text-ink-muted text-micro">
                        {isMissedDay
                          ? "이틀 연속 금지와 같은 날 단백질 겹침을 지키고, 하루 기준에서 지금보다 멀어지지 않는 메뉴만 나옵니다."
                          : "이틀 연속 금지, 같은 날 단백질 겹침, 하루 기준을 지키는 메뉴만 나옵니다."}
                      </p>
                    </>
                  )}
                </Drawer.Content>
              </>
            )}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
