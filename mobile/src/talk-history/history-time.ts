/**
 * 대화 기록의 {때} (design-v3 46.2, 51.3과 같은 표기, v2 1.13): 서버 시각(ISO, UTC)을 한국 시간으로.
 * 오늘이면 `오늘 오후 3:20`, 어제면 `어제 오후 3:20`, 그 전이면 `12.5(토) 오후 3:20`, 올해가 아니면 `2025.12.5(금) 오후 3:20`.
 * 기록 시각은 실제 시각이라 "오늘"도 폰 시계의 한국 날짜로 센다 (식단의 오늘 고정과 상관없다).
 */
import { addDays, weekdayOf } from "../../../domain/date.ts";
import { todayInKorea } from "../../../domain/today.ts";
import { WEEKDAY_SHORT } from "../plan/plan-format";

const KOREA_TIME = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Seoul",
  hour: "numeric",
  minute: "2-digit",
  hourCycle: "h23",
});

function clockOf(at: Date): string {
  const parts = KOREA_TIME.formatToParts(at);
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  const half = hour < 12 ? "오전" : "오후";
  const shown = hour % 12 === 0 ? 12 : hour % 12;
  return `${half} ${shown}:${minute}`;
}

export function formatHistoryMoment(iso: string, now: Date): string {
  const at = new Date(iso);
  const date = todayInKorea(at);
  const today = todayInKorea(now);
  const clock = clockOf(at);
  if (date === today) return `오늘 ${clock}`;
  if (date === addDays(today, -1)) return `어제 ${clock}`;
  const [year, month, day] = date.split("-").map(Number);
  const label = `${month}.${day}(${WEEKDAY_SHORT[weekdayOf(date)]})`;
  return date.slice(0, 4) === today.slice(0, 4)
    ? `${label} ${clock}`
    : `${year}.${label} ${clock}`;
}
