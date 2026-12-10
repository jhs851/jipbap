import { useState } from "react";
import {
  CART_COUNT_ERROR,
  CART_COUNT_MAX,
  checkCartCount,
} from "./cart-count-check";
import type { CartRunItem } from "./cart-run-model";

type CountField = {
  text: string;
  /** 마지막으로 맞았던 값 (±는 여기서 시작, 둘째 줄도 이 값) */
  last: number;
  /** 빈칸 문구는 칸을 떠날 때 보인다 */
  leftEmpty: boolean;
};

export type CartConfirmBlock = "invalid" | "zero" | null;

/**
 * 담기 확인의 개수 (design-v2 20.15 C-21, 앱 자리 design-v3 54.5). 확인을 열 때마다 받은 개수(계산값 또는 남은 품목 담기의
 * 이번에 쓴 개수)에서 시작하고, 저장하지 않는다(F3-43 2번).
 */
export function useCartConfirm(items: readonly CartRunItem[]) {
  const [fields, setFields] = useState<CountField[]>(() =>
    items.map((item) => ({
      text: String(item.count),
      last: item.count,
      leftEmpty: false,
    })),
  );

  function update(index: number, change: (field: CountField) => CountField) {
    setFields((current) =>
      current.map((field, at) => (at === index ? change(field) : field)),
    );
  }

  function type(index: number, text: string) {
    update(index, (field) => {
      const checked = checkCartCount(text);
      return {
        text,
        last: checked.kind === "ok" ? checked.value : field.last,
        leftEmpty: false,
      };
    });
  }

  function leave(index: number) {
    update(index, (field) => ({
      ...field,
      leftEmpty: field.text.trim() === "",
    }));
  }

  /** ±1: 잘못된 값이면 마지막으로 맞았던 값에서 (오류를 지운다). 범위를 넘으면 그대로 */
  function step(index: number, delta: 1 | -1): number | null {
    const field = fields[index];
    if (field === undefined) return null;
    const next = field.last + delta;
    if (next < 0 || next > CART_COUNT_MAX) return null;
    update(index, () => ({ text: String(next), last: next, leftEmpty: false }));
    return next;
  }

  /** 줄에 보일 오류 문구 (빈칸은 칸을 떠난 뒤에만) */
  function errorOf(index: number): string | null {
    const field = fields[index];
    if (field === undefined) return null;
    const checked = checkCartCount(field.text);
    if (checked.kind === "ok") return null;
    if (checked.error === "empty" && !field.leftEmpty) return null;
    return CART_COUNT_ERROR[checked.error];
  }

  const invalidIndexes = fields.flatMap((field, index) =>
    checkCartCount(field.text).kind === "ok" ? [] : [index],
  );
  const counts = fields.map((field) => {
    const checked = checkCartCount(field.text);
    return checked.kind === "ok" ? checked.value : field.last;
  });
  /** 0으로 둔 줄 (이번에 뺌 — 맞는 값 0만) */
  const skippedCount = fields.filter((field) => {
    const checked = checkCartCount(field.text);
    return checked.kind === "ok" && checked.value === 0;
  }).length;
  /** 제목의 n: 0이 아닌 줄 (잘못된 줄도 센다) */
  const titleCount = fields.length - skippedCount;
  const block: CartConfirmBlock =
    invalidIndexes.length > 0
      ? "invalid"
      : counts.every((count) => count === 0)
        ? "zero"
        : null;

  return {
    fields,
    counts,
    titleCount,
    skippedCount,
    block,
    /** 담기 시작을 막을 때 초점을 옮길 칸 (첫 잘못된 칸, 모두 0이면 첫 줄) */
    focusIndex: invalidIndexes[0] ?? 0,
    type,
    leave,
    step,
    errorOf,
  };
}
