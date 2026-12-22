import { useEffect, useState } from "react";
import { nextShareBoundaryAfter } from "./share-meal-time";

/**
 * 공유 항목을 그릴 때의 시각. 화면이 보이는 동안 한국 00:00·14:00 경계가 지나면 새 시각으로 다시 그린다 (design-v3 62.1).
 * 누른 순간에 다시 고르지 않는다: 보이는 항목이 보내는 끼니다.
 */
export function useShareClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const wait = nextShareBoundaryAfter(now).getTime() - Date.now();
    const timer = setTimeout(() => setNow(new Date()), Math.max(wait, 0));
    return () => clearTimeout(timer);
  }, [now]);
  return now;
}
