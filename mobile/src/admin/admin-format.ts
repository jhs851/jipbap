/**
 * 사용자 관리의 시각 글자 (design-v3 32.3·32.4, v2 1.13). 서버가 주는 ISO 시각을 한국 시간으로 읽는다
 * (폰의 시간대와 상관없이: UTC에 9시간을 더해 UTC 값으로 꺼낸다. 한국은 서머타임이 없다).
 */
import type { Weekday } from "../../../domain/settings.ts";
import { WEEKDAY_SHORT } from "../plan/plan-format";

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WEEKDAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function kst(iso: string) {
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
  const t = kst(iso);
  const thisYear = kst(now.toISOString()).year;
  const label = `${t.month}.${t.day}(${t.weekday})`;
  return t.year === thisYear ? label : `${t.year}.${label}`;
}

/** `12.1(월) 14:32` */
export function formatKstDateTime(iso: string, now: Date = new Date()): string {
  const t = kst(iso);
  return `${formatKstDay(iso, now)} ${t.hour}:${t.minute}`;
}

/** VoiceOver용 `12월 1일 월요일 14시 32분` */
export function formatKstForReader(iso: string): string {
  const t = kst(iso);
  return `${t.month}월 ${t.day}일 ${t.weekday}요일 ${Number(t.hour)}시 ${Number(t.minute)}분`;
}

/** 이번 달 AI 사용 (32.4 칸 3): `0회` / `12회 · 약 $0.34` / `3회 · $0.01 미만` */
export function formatAiUsage(usage: {
  calls: number;
  approxUsd: number;
}): string {
  if (usage.calls === 0) return "0회";
  const usd =
    usage.approxUsd < 0.01 ? "$0.01 미만" : `약 $${usage.approxUsd.toFixed(2)}`;
  return `${usage.calls}회 · ${usd}`;
}
