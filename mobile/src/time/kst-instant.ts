/**
 * 한국 날짜("YYYY-MM-DD")와 한국 시각("HH:MM")의 순간. 폰의 시간대와 상관없다 (한국은 서머타임이 없어 늘 UTC+9).
 * 위젯 타임라인(10.2)과 알림 예약(11.1)이 같은 계산을 쓴다.
 */
const KST_OFFSET_HOURS = 9;

export function kstInstant(date: string, time: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(
    Date.UTC(year, month - 1, day, hour - KST_OFFSET_HOURS, minute),
  );
}
