/**
 * 앱 밖(위젯, 알림)에서 "식단 탭의 이 날을 열어라"는 부탁 (docs/design-v2.md 10.5, 11.3).
 * 부탁은 받은 곳(+native-intent, 알림 누름)과 들어주는 곳(보던 주 ViewedWeekProvider)이 달라서 이 작은 저장소로 건넨다.
 * 부탁이 들어온 주·요일이 새 "보던 주"가 된다 (1.3). 탭을 식단으로 옮기는 일은 부탁한 쪽이 한다.
 */

/** 위젯을 누르면 여는 주소. 식단 탭, 오늘이 속한 주, 오늘 (10.5) */
export const TODAY_LINK = "jipbap://today";

export type PlanDayRequest =
  | { kind: "today" }
  | { kind: "day"; weekStart: string; day: string };

let pending: PlanDayRequest | null = null;
const listeners = new Set<() => void>();

export function requestPlanDay(request: PlanDayRequest): void {
  pending = request;
  for (const listener of listeners) listener();
}

/** 들어온 부탁을 꺼낸다 (한 번만 들어준다). 없으면 null */
export function takePlanDayRequest(): PlanDayRequest | null {
  const request = pending;
  pending = null;
  return request;
}

export function subscribePlanDayRequests(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 위젯 주소인지. 시스템이 넘기는 값은 전체 주소일 수도, 경로만일 수도 있다 */
export function isTodayLink(path: string): boolean {
  return /^(jipbap:\/\/)?\/*today\/?(\?.*)?$/.test(path);
}
