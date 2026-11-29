/**
 * 만든 타임라인을 위젯에 넘긴다 (expo-widgets `updateTimeline`: 넘긴 칸을 iOS가 그 시각에 바꿔 그린다).
 * 위젯 네이티브 부분이 없는 빌드(예: 위젯을 넣기 전 시뮬레이터 앱)에서는 아무것도 하지 않는다.
 * 위젯 정의 파일은 여기서만 불러온다 (불러오는 순간 네이티브에 등록되기 때문).
 * 넘기다 실패해도 앱은 그대로 쓴다 (위젯은 전에 넘긴 값 그대로, 다음에 식단을 읽을 때 다시 넘긴다).
 */
import { nativeAvailability } from "../ui/native-availability";
import type { TodayTimelineEntry } from "./build-today-timeline";

export function pushTodayTimeline(entries: TodayTimelineEntry[]): void {
  if (!nativeAvailability.widgets) return;
  const { todayWidget } =
    require("./today-widget") as typeof import("./today-widget");
  try {
    todayWidget.updateTimeline(entries);
  } catch {
    // 위젯 저장 실패가 앱을 멈추지 않게 한다
  }
}
