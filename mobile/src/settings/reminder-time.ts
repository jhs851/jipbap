/**
 * 평가 요청 시각의 표시 (docs/design-v2.md 11.5). 서버 값은 한국 시간 "HH:MM", 30분 단위.
 */
import {
  RATING_REMINDER_RANGES,
  RATING_REMINDER_STEP_MINUTES,
  type RatingReminderSlot,
} from "../../../domain/rating-reminder.ts";

function minutesOf(time: string): number {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return hour * 60 + minute;
}

function timeOf(minutes: number): string {
  const hour = String(Math.floor(minutes / 60)).padStart(2, "0");
  const minute = String(minutes % 60).padStart(2, "0");
  return `${hour}:${minute}`;
}

/** 고를 수 있는 시각 (양 끝 포함, 30분 간격). 점심 11개, 저녁 12개 */
export function reminderTimeOptions(slot: RatingReminderSlot): string[] {
  const { from, to } = RATING_REMINDER_RANGES[slot];
  const options: string[] = [];
  for (
    let minutes = minutesOf(from);
    minutes <= minutesOf(to);
    minutes += RATING_REMINDER_STEP_MINUTES
  ) {
    options.push(timeOf(minutes));
  }
  return options;
}

/** 시스템 표기와 같은 모양: `오후 2:00`, `오전 11:30` */
export function formatReminderTime(time: string): string {
  const minutes = minutesOf(time);
  const hour = Math.floor(minutes / 60);
  const minute = String(minutes % 60).padStart(2, "0");
  const half = hour < 12 ? "오전" : "오후";
  const shown = hour % 12 === 0 ? 12 : hour % 12;
  return `${half} ${shown}:${minute}`;
}
