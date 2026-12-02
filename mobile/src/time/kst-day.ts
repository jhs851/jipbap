/**
 * 서버가 주는 ISO 시각을 한국 날짜로 읽은 글자 (v2 1.13). 폰의 시간대와 상관없이: UTC에 9시간을 더해 UTC 값으로 꺼낸다
 * (한국은 서머타임이 없다). 사용자 관리(design-v3 32.3·32.4)와 휴지통(36.4)이 쓴다.
 */
import type { Weekday } from "../../../domain/settings.ts";
import { WEEKDAY_SHORT } from "../plan/plan-format";

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WEEKDAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export function kstParts(iso: string) {
  const date = new Date(Date.parse(iso) + KST_OFFSET_MS);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    weekday: WEEKDAY_SHORT[WEEKDAYS[date.getUTCDay()] ?? "sun"],
    hour: String(date.getUTCHours()).padStart(2, "0"),
    minute: String(date.getUTCMinutes()).padStart(2, "0"),
  };
}

/** `12.1(월)`, 올해가 아니면 `2027.1.3(일)` */
export function formatKstDay(iso: string, now: Date = new Date()): string {
  const t = kstParts(iso);
  const thisYear = kstParts(now.toISOString()).year;
  const label = `${t.month}.${t.day}(${t.weekday})`;
  return t.year === thisYear ? label : `${t.year}.${label}`;
}

/** VoiceOver용 `12월 2일 수요일` */
export function formatKstDayForReader(iso: string): string {
  const t = kstParts(iso);
  return `${t.month}월 ${t.day}일 ${t.weekday}요일`;
}
