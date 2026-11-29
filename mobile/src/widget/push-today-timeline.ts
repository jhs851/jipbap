/**
 * 만든 타임라인을 위젯에 넘긴다 (expo-widgets `updateTimeline`: 넘긴 칸을 iOS가 그 시각에 바꿔 그린다).
 * 위젯 네이티브 부분이 없는 빌드(예: 위젯을 넣기 전 시뮬레이터 앱)에서는 아무것도 하지 않는다.
 * 위젯 정의 파일은 여기서만 불러온다 (불러오는 순간 네이티브에 등록되기 때문).
 */
import { nativeAvailability } from "../ui/native-availability";
import type { TodayTimelineEntry } from "./build-today-timeline";

export function pushTodayTimeline(entries: TodayTimelineEntry[]): void {
  if (!nativeAvailability.widgets) return;
  const { todayWidget } =
    require("./today-widget") as typeof import("./today-widget");
  todayWidget.updateTimeline(entries);
}
