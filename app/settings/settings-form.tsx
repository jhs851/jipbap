"use client";

import { Info } from "lucide-react";
import { useLayoutEffect, useRef, useState, useTransition } from "react";
import type { Settings } from "@/domain/settings";
import type {
  SaveSettingsResult,
  SettingsErrorCode,
  SettingsField,
} from "@/domain/settings-input";
import type { UnexpectedFailure } from "@/domain/write-result";
import { PRIMARY_BUTTON } from "../_components/button-class";
import { AlertLine } from "../(plan)/alert-line";
import { BusyLabel } from "../(plan)/busy-label";
import { type PlanNotice, SAVE_FAILED_NOTICE } from "../(plan)/plan-notice";
import { saveSettingsAction } from "./actions";
import { CheatSlotChoice } from "./cheat-slot-choice";
import { NumberField } from "./number-field";
import { SettingsCard } from "./settings-card";
import { type SettingsFormValues, toFormValues } from "./settings-form-values";
import {
  fieldErrorText,
  SETTINGS_INVALID_NOTICE,
  SETTINGS_SAVED_NOTICE,
} from "./settings-notice";
import { WeekdaySelect } from "./weekday-select";

interface SettingsFormProps {
  settings: Settings;
}

type FieldErrors = Partial<Record<SettingsField, SettingsErrorCode>>;

/** 화면에서 위에서 아래로의 순서. 거절되면 맨 위의 오류 항목으로 포커스를 옮긴다 (4.4) */
const FIELD_ORDER: readonly SettingsField[] = [
  "dailyKcal",
  "dailyProteinG",
  "cheatWeekday",
  "cheatSlot",
];

/**
 * 하루 영양 기준과 치팅밀 카드, 안내 상자, 저장 버튼 (docs/design.md 5.1, 5.3).
 *
 * - 값을 바꾸기만 해서는 저장되지 않는다. 저장 버튼(또는 입력 칸에서 Enter)을 눌러야 서버에 보낸다.
 * - 검사는 서버가 한다 (saveSettings). 거절되면 항목 바로 아래에 5.3의 문구, 버튼 아래에 "입력을 확인해 주세요."가 나온다.
 *   항목 문구는 입력하는 도중에 지우지 않고 다시 저장할 때 다시 검사한다 (4.4와 같은 모양).
 * - 예상 못 한 오류면 버튼 아래에 1.9의 문구만 나오고 항목 아래에는 아무것도 붙지 않는다. 입력하던 값은 그대로다 (V5).
 * - "저장했습니다."는 값을 다시 고치기 시작하면 사라진다.
 * - 화면을 떠나면(하단 탭, 뒤로 가기) 알림 줄, 항목 오류, 저장하지 않은 입력값을 버린다 (1.9 "화면을 떠나면의 뜻").
 *   Next는 떠난 화면을 지우지 않고 숨겨 두었다(Activity) 돌아오면 그대로 보이므로, 숨겨질 때 도는 정리 함수에서 비운다
 *   (node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md).
 */
export function SettingsForm({ settings }: SettingsFormProps) {
  // null이면 저장된 값(settings) 그대로다. 입력을 고치기 시작하면 그 값을 담는다
  const [edited, setEdited] = useState<SettingsFormValues | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState<PlanNotice | null>(null);
  const [isSaving, startSaving] = useTransition();
  const kcalRef = useRef<HTMLInputElement>(null);
  const proteinRef = useRef<HTMLInputElement>(null);
  const weekdayRef = useRef<HTMLSelectElement>(null);
  const slotRef = useRef<HTMLInputElement>(null);

  const values = edited ?? toFormValues(settings);

  useLayoutEffect(() => {
    return () => {
      setEdited(null);
      setErrors({});
      setNotice(null);
    };
  }, []);

  function errorOf(field: SettingsField): string | null {
    const code = errors[field];
    return code === undefined ? null : fieldErrorText(field, code);
  }

  function change<K extends keyof SettingsFormValues>(
    field: K,
    value: SettingsFormValues[K],
  ) {
    setEdited({ ...values, [field]: value });
    if (notice?.tone === "done") setNotice(null);
  }

  function focusField(field: SettingsField) {
    const element = {
      dailyKcal: kcalRef,
      dailyProteinG: proteinRef,
      cheatWeekday: weekdayRef,
      cheatSlot: slotRef,
    }[field].current;
    element?.focus();
  }

  function showResult(result: SaveSettingsResult | UnexpectedFailure) {
    if (result.ok) {
      setEdited(toFormValues(result.settings));
      setErrors({});
      setNotice(SETTINGS_SAVED_NOTICE);
      return;
    }
    if (result.reason === "unexpected") {
      setErrors({});
      setNotice(SAVE_FAILED_NOTICE);
      return;
    }
    const next: FieldErrors = {};
    for (const { field, code } of result.errors) next[field] = code;
    setErrors(next);
    setNotice(SETTINGS_INVALID_NOTICE);
    const first = FIELD_ORDER.find((field) => next[field] !== undefined);
    if (first !== undefined) focusField(first);
  }

  function save() {
    if (isSaving) return;
    setNotice(null);
    const submitted = values;
    startSaving(async () => {
      let result: SaveSettingsResult | UnexpectedFailure;
      try {
        result = await saveSettingsAction(submitted);
      } catch {
        // 서버에 닿지 못했을 때(연결 끊김 등)도 저장 실패로 보인다 (V5)
        result = { ok: false, reason: "unexpected" };
      }
      startSaving(() => showResult(result));
    });
  }

  return (
    // 덩어리(카드, 안내 상자, 저장 버튼) 사이 16, 저장 버튼과 그 알림 줄 사이 8 (5.1)
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <SettingsCard title="하루 영양 기준">
        <NumberField
          ref={kcalRef}
          label="칼로리"
          unit="kcal"
          value={values.dailyKcal}
          error={errorOf("dailyKcal")}
          onValueChange={(value) => change("dailyKcal", value)}
        />
        <NumberField
          ref={proteinRef}
          label="단백질"
          unit="g"
          value={values.dailyProteinG}
          error={errorOf("dailyProteinG")}
          onValueChange={(value) => change("dailyProteinG", value)}
        />
        <p className="text-caption text-ink-muted">
          하루 합계가 칼로리 기준의 90~110%, 단백질 기준의 90% 이상이면 기준
          충족입니다.
        </p>
      </SettingsCard>
      <SettingsCard title="치팅밀">
        <WeekdaySelect
          ref={weekdayRef}
          value={values.cheatWeekday}
          error={errorOf("cheatWeekday")}
          onValueChange={(value) => change("cheatWeekday", value)}
        />
        <CheatSlotChoice
          ref={slotRef}
          value={values.cheatSlot}
          error={errorOf("cheatSlot")}
          onValueChange={(value) => change("cheatSlot", value)}
        />
      </SettingsCard>
      <p className="flex items-start gap-2 rounded-control bg-surface-muted p-3 text-caption text-ink-muted">
        {/* 아이콘을 첫 줄 글자 높이(20)의 가운데에 둔다 */}
        <span className="flex h-5 shrink-0 items-center">
          <Info aria-hidden="true" className="size-4" />
        </span>
        <span>
          설정을 바꿔도 이미 만든 식단의 메뉴는 그대로입니다. 다음에 새로 짤
          때부터 반영됩니다. 하루 합계의 상태 표시는 바뀐 기준으로 바로 다시
          판정됩니다.
        </span>
      </p>
      <div className="flex flex-col gap-2">
        <button
          type="submit"
          className={`${PRIMARY_BUTTON} w-full`}
          disabled={isSaving}
          aria-busy={isSaving}
        >
          {isSaving ? <BusyLabel>저장 중…</BusyLabel> : "저장"}
        </button>
        {notice !== null && (
          <AlertLine tone={notice.tone}>{notice.text}</AlertLine>
        )}
      </div>
    </form>
  );
}
