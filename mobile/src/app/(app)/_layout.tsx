import { AiLockProvider } from "../../ai-lock/ai-lock-provider";
import { AppTabs } from "../../navigation/app-tabs";
import { NotificationBoot } from "../../notifications/notification-boot";
import { NotificationScheduleSync } from "../../notifications/notification-schedule-sync";
import { PlanNoticesProvider } from "../../plan/plan-notices-provider";
import { ViewedWeekProvider } from "../../viewed-week/viewed-week-provider";
import { TodayWidgetSync } from "../../widget/today-widget-sync";

/**
 * 승인된 사람의 앱: 시스템 탭 바 하나에 탭 4개 (docs/design-v2.md 1.1). 로그인 묶음(31.2)과 따로 그려진다.
 * 보던 주·AI 잠금·식단 알림 줄은 탭 바깥에 두고(대화 시트와 여러 탭이 함께 씀), 위젯 타임라인(10장)과 알림의 바탕(11장)도
 * 이 안에서만 돈다. 로그아웃하면 이 묶음이 통째로 내려가 앞 사람의 상태가 다음 사람에게 남지 않는다 (F3-01 6번).
 */
export default function AppLayout() {
  return (
    <ViewedWeekProvider>
      <AiLockProvider>
        <PlanNoticesProvider>
          <AppTabs />
          <TodayWidgetSync />
          <NotificationBoot />
          <NotificationScheduleSync />
        </PlanNoticesProvider>
      </AiLockProvider>
    </ViewedWeekProvider>
  );
}
