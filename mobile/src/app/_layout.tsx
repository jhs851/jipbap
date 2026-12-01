import { QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import {
  connectAppStateToQueryFocus,
  createQueryClient,
} from "../api/query-client";
import { AuthProvider } from "../auth/auth-provider";
import { registerDevMenu } from "../dev/dev-menu";
import { WindowSizeBadge } from "../dev/window-size-badge";
import { RootStack } from "../navigation/root-stack";
import { useNavigationTheme } from "../navigation/use-navigation-theme";

connectAppStateToQueryFocus();
registerDevMenu();

/**
 * 앱의 뿌리 (docs/design-v3/01-account-entry.md 31.2): 서버 데이터 캐시(TanStack Query)와 로그인 상태를 두고,
 * 승인된 사람에게만 탭 화면 묶음((app), v2 1.1)을, 그 밖에는 로그인 묶음((auth))을 그린다.
 * 상태가 바뀌면 묶음이 움직임 없이 바뀐다.
 */
export default function RootLayout() {
  const navigationTheme = useNavigationTheme();
  const [queryClient] = useState(createQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemeProvider value={navigationTheme}>
          <StatusBar style="auto" />
          <RootStack />
          {__DEV__ && <WindowSizeBadge />}
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
