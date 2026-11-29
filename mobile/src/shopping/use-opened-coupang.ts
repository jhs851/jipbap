import { useState } from "react";
import {
  type OpenedCoupang,
  readOpenedCoupang,
  writeOpenedCoupang,
} from "./opened-coupang-storage";

/**
 * 그 주에서 쿠팡을 열어 본 재료 id들과, 쿠팡 버튼을 눌렀을 때 부를 함수 (docs/design-v2.md 3.4).
 * @param weekStart 보고 있는 주의 월요일
 * @param today 서버의 오늘 (view.today). 기억한 날과 다르면 비어 있는 것으로 본다
 */
export function useOpenedCoupang(weekStart: string, today: string) {
  const [saved, setSaved] = useState<OpenedCoupang | null>(readOpenedCoupang);
  const current = saved?.today === today ? saved : null;
  const opened: ReadonlySet<number> = new Set(current?.weeks[weekStart] ?? []);

  function markOpened(ingredientId: number) {
    if (opened.has(ingredientId)) return;
    const next: OpenedCoupang = {
      today,
      weeks: { ...current?.weeks, [weekStart]: [...opened, ingredientId] },
    };
    writeOpenedCoupang(next);
    setSaved(next);
  }

  return { opened, markOpened };
}
