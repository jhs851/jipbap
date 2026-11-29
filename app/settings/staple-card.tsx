"use client";

import { ChevronDown } from "lucide-react";
import { useLayoutEffect, useRef, useState, useTransition } from "react";
import type {
  SetStapleIngredientResult,
  StapleSettingsView,
} from "@/domain/staple-settings";
import type { UnexpectedFailure } from "@/domain/write-result";
import { SECONDARY_BUTTON } from "../_components/button-class";
import { fieldClass } from "../_components/field-class";
import { AlertLine } from "../(plan)/alert-line";
import type { PlanNotice } from "../(plan)/plan-notice";
import { setStapleIngredientAction } from "./actions";
import { SettingsCard } from "./settings-card";
import { stapleNoticeOf } from "./settings-notice";
import { StapleRow } from "./staple-row";
import { SteadyBusyLabel } from "./steady-busy-label";

interface StapleCardProps {
  view: StapleSettingsView;
}

/** 저장 중이거나 문구를 보일 자리: 추가 줄, 또는 해제하는 품목의 재료 id */
type StapleTarget = "add" | number;

/**
 * 상시 재고 품목 카드 (docs/design.md 5.5). 위쪽의 저장 버튼과 따로, 누르는 즉시 저장한다.
 *
 * - 품목 줄의 순서와 해제할 수 있는지는 be가 준 그대로 쓴다 (getStapleSettingsView, docs/api.md 19장).
 * - 추가·해제는 서버가 저장을 마치고 화면을 다시 그린 뒤에 품목 줄에 반영된다. 그동안 버튼은 "추가 중…"/"해제 중…"이다.
 *   먼저 바꿔 보여 주지 않으므로 실패하면 품목 줄은 하기 전 그대로다.
 * - 저장은 한 번에 하나씩: 진행 중에는 이 카드의 추가·해제 버튼을 모두 누를 수 없다.
 * - 실패 문구는 추가는 추가 줄 아래, 해제는 그 품목 줄 아래에 나온다. 선택 칸에 골라 둔 값은 그대로 남는다.
 * - 성공하면 해제한 줄이나 누른 추가 버튼이 사라지거나 누를 수 없게 되므로, 키보드 포커스를 선택 칸으로 옮긴다.
 * - 화면을 떠나면 실패 문구와 선택 칸에 골라 둔 값을 버린다 (1.9. 숨겨질 때 도는 정리 함수, settings-form.tsx와 같다).
 */
export function StapleCard({ view }: StapleCardProps) {
  const [selectedId, setSelectedId] = useState("");
  const [busyTarget, setBusyTarget] = useState<StapleTarget | null>(null);
  const [notice, setNotice] = useState<{
    target: StapleTarget;
    notice: PlanNotice;
  } | null>(null);
  const [, startTransition] = useTransition();
  const selectRef = useRef<HTMLSelectElement>(null);

  const locked = busyTarget !== null;

  useLayoutEffect(() => {
    return () => {
      setSelectedId("");
      setNotice(null);
    };
  }, []);

  function noticeAt(target: StapleTarget): PlanNotice | null {
    return notice !== null && notice.target === target ? notice.notice : null;
  }

  function save(target: StapleTarget, ingredientId: number, isStaple: boolean) {
    if (locked) return;
    setBusyTarget(target);
    setNotice(null);
    startTransition(async () => {
      let result: SetStapleIngredientResult | UnexpectedFailure;
      try {
        result = await setStapleIngredientAction({ ingredientId, isStaple });
      } catch {
        // 서버에 닿지 못했을 때(연결 끊김 등)도 저장 실패로 보인다 (V5)
        result = { ok: false, reason: "unexpected" };
      }
      const failure = stapleNoticeOf(result);
      startTransition(() => {
        setBusyTarget(null);
        if (failure === null) {
          if (target === "add") setSelectedId("");
          selectRef.current?.focus();
        } else {
          setNotice({ target, notice: failure });
        }
      });
    });
  }

  const addNotice = noticeAt("add");

  return (
    <SettingsCard title="상시 재고 품목">
      <p className="text-caption text-ink-muted">
        장보기에서 수량 대신 '재고 확인'으로 나오는 품목입니다. 추가와 해제는
        바로 저장됩니다.
      </p>
      <div>
        <ul className="divide-y divide-line border-line border-t">
          {view.staples.map((item) => (
            <StapleRow
              key={item.id}
              item={item}
              isReleasing={busyTarget === item.id}
              locked={locked}
              notice={noticeAt(item.id)}
              onRelease={() => save(item.id, item.id, false)}
            />
          ))}
        </ul>
        <p className="mt-2 text-ink-muted text-micro">
          분량을 정하지 않는 품목은 해제할 수 없습니다.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <select
              ref={selectRef}
              aria-label="상시 재고에 추가할 품목"
              value={selectedId}
              onChange={(event) => setSelectedId(event.currentTarget.value)}
              // 품목을 고르기 전의 처음 값(품목 고르기)은 ink-muted다 (1.3)
              className={`${fieldClass(false)} appearance-none ${selectedId === "" ? "text-ink-muted" : "text-ink"}`}
            >
              <option value="" disabled>
                품목 고르기
              </option>
              {view.options.map((option) => (
                <option key={option.id} value={option.id} className="text-ink">
                  {option.name}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-3 my-auto size-5 text-ink-muted"
            />
          </div>
          <button
            type="button"
            className={`${SECONDARY_BUTTON} h-12 shrink-0 px-4`}
            disabled={selectedId === "" || locked}
            aria-busy={busyTarget === "add"}
            onClick={() => save("add", Number(selectedId), true)}
          >
            <SteadyBusyLabel
              busy={busyTarget === "add"}
              idle="추가"
              busyText="추가 중…"
            />
          </button>
        </div>
        {addNotice !== null && (
          <AlertLine tone={addNotice.tone}>{addNotice.text}</AlertLine>
        )}
      </div>
    </SettingsCard>
  );
}
