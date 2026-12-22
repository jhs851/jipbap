import { todayInKorea } from "../../../domain/today.ts";

/** 지금 보내는 끼니: 그날 점심 또는 저녁 (간식은 보내지 않는다). */
export type ShareSlot = "lunch" | "dinner";

/** 점심에서 저녁으로 넘어가는 한국 시각 (design-v3 62.1). 평가 알림 시각 설정과 엮지 않는다. */
const DINNER_FROM_HOUR = 14;
const KOREA_OFFSET_MS = 9 * 60 * 60 * 1000;

const KOREA_HOUR_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Seoul",
  hour: "2-digit",
  hourCycle: "h23",
});

function koreaHourOf(now: Date): number {
  const hour = KOREA_HOUR_FORMAT.formatToParts(now).find(
    (part) => part.type === "hour",
  );
  if (hour === undefined) throw new Error("시각에 hour가 없다");
  return Number(hour.value);
}

/**
 * 지금 보낼 끼니 (design-v3 62.1). 기준은 아이폰 시간대가 아니라 한국 시각이다.
 * 한국 00:00~13:59는 그날 점심, 14:00~23:59는 그날 저녁.
 */
export function shareMealTimeOf(now: Date): { date: string; slot: ShareSlot } {
  return {
    date: todayInKorea(now),
    slot: koreaHourOf(now) < DINNER_FROM_HOUR ? "lunch" : "dinner",
  };
}

/** 다음 경계(한국 00:00 또는 14:00)의 순간. 화면이 그때 메뉴 항목을 다시 그린다 (62.1 "보이는 것과 보내는 것은 같다"). */
export function nextShareBoundaryAfter(now: Date): Date {
  // 한국은 서머타임이 없어 UTC+9로 고정이다
  const korea = new Date(now.getTime() + KOREA_OFFSET_MS);
  const midnight = Date.UTC(
    korea.getUTCFullYear(),
    korea.getUTCMonth(),
    korea.getUTCDate(),
  );
  const dinnerFrom = midnight + DINNER_FROM_HOUR * 60 * 60 * 1000;
  const next =
    korea.getTime() < dinnerFrom ? dinnerFrom : midnight + 24 * 60 * 60 * 1000;
  return new Date(next - KOREA_OFFSET_MS);
}
