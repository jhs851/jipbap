/**
 * 사용자 관리의 시각 글자 (design-v3 32.3·32.4, v2 1.13). 서버가 주는 ISO 시각을 한국 시간으로 읽는다
 * (날짜 글자는 time/kst-day.ts).
 */
import { formatKstDay, kstParts } from "../time/kst-day";

/** `12.1(월) 14:32` */
export function formatKstDateTime(iso: string, now: Date = new Date()): string {
  const t = kstParts(iso);
  return `${formatKstDay(iso, now)} ${t.hour}:${t.minute}`;
}

/** VoiceOver용 `12월 1일 월요일 14시 32분` */
export function formatKstForReader(iso: string): string {
  const t = kstParts(iso);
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
