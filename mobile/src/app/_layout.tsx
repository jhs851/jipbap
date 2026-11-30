import { QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import {
  connectAppStateToQueryFocus,
  createQueryClient,
} from "../api/query-client";
import { registerDevMenu } from "../dev/dev-menu";
import { WindowSizeBadge } from "../dev/window-size-badge";
import { useNavigationTheme } from "../navigation/use-navigation-theme";
import { NotificationBoot } from "../notifications/notification-boot";
import { NotificationScheduleSync } from "../notifications/notification-schedule-sync";
import { useColors } from "../theme/use-colors";
import { ViewedWeekProvider } from "../viewed-week/viewed-week-provider";
import { TodayWidgetSync } from "../widget/today-widget-sync";

connectAppStateToQueryFocus();
registerDevMenu();

/**
 * 앱의 뼈대: 시스템 탭 바 하나에 탭 4개 (docs/design-v2.md 1.1).
 * 탭마다 자기 Stack을 가진다(각 폴더의 _layout.tsx). 앱을 처음 열면 주소가 "/"라 식단 탭이다.
 * 탭 바의 바탕·높이·전환은 시스템이 정하고, 앱은 고른 탭의 색(tintColor = accent)만 넘긴다.
 * 서버 데이터 캐시(TanStack Query)와 보던 주·고른 요일(식단·장보기 탭이 함께 씀)을 탭 바깥에 둔다.
 * 위젯 타임라인(10장)과 알림의 바탕(11장)도 탭과 상관없이 늘 돈다 (화면에는 그리지 않는다).
 */
export default function RootLayout() {
  const colors = useColors();
  const navigationTheme = useNavigationTheme();
  const [queryClient] = useState(createQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <ViewedWeekProvider>
        <ThemeProvider value={navigationTheme}>
          <StatusBar style="auto" />
          <NativeTabs tintColor={colors.accent}>
            <NativeTabs.Trigger name="(plan)">
              <NativeTabs.Trigger.Label>식단</NativeTabs.Trigger.Label>
              <NativeTabs.Trigger.Icon sf="calendar" />
            </NativeTabs.Trigger>
            <NativeTabs.Trigger name="shopping">
              <NativeTabs.Trigger.Label>장보기</NativeTabs.Trigger.Label>
              <NativeTabs.Trigger.Icon
                sf={{ default: "cart", selected: "cart.fill" }}
              />
            </NativeTabs.Trigger>
            <NativeTabs.Trigger name="recipes">
              <NativeTabs.Trigger.Label>레시피</NativeTabs.Trigger.Label>
              <NativeTabs.Trigger.Icon
                sf={{ default: "book", selected: "book.fill" }}
              />
            </NativeTabs.Trigger>
            <NativeTabs.Trigger name="settings">
              <NativeTabs.Trigger.Label>설정</NativeTabs.Trigger.Label>
              <NativeTabs.Trigger.Icon
                sf={{ default: "gearshape", selected: "gearshape.fill" }}
              />
            </NativeTabs.Trigger>
          </NativeTabs>
          <TodayWidgetSync />
          <NotificationBoot />
          <NotificationScheduleSync />
          {__DEV__ && <WindowSizeBadge />}
        </ThemeProvider>
      </ViewedWeekProvider>
    </QueryClientProvider>
  );
}
