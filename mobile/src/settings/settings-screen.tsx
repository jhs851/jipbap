import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import { REFRESH_FAILED } from "../plan/plan-messages";
import { space } from "../theme/tokens";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { NotificationGroup } from "./notification-group";
import { SettingsForm } from "./settings-form";
import { useSettings, useStaples } from "./settings-requests";
import { SettingsSkeleton } from "./settings-skeleton";
import { StapleGroup } from "./staple-group";

/**
 * 설정 화면 (docs/design-v2.md 5장, F2-12). 큰 제목, 막대 단추 없음, 당겨서 새로 고침 없음 (입력 화면).
 * - 다시 나타나면(탭을 옮겼다 돌아오거나 앱이 다시 앞으로) 서버 값을 다시 읽는다 (5.1, 5.4).
 * - 다른 탭으로 떠나면 저장하지 않은 입력·오류 문구·알림을 버린다: 안쪽을 새로 그려 저장된 값에서 다시 시작한다 (5.3).
 *   넓은 배치에서 접고 펴는 것은 떠나는 것이 아니라 그대로 남는다 (5.6).
 */
export function SettingsScreen() {
  const settings = useSettings();
  const staples = useStaples();
  const [visit, setVisit] = useState(0);
  const [dismissedErrorAt, setDismissedErrorAt] = useState(0);
  const firstFocus = useRef(true);
  const queries = useRef({ settings, staples });
  queries.current = { settings, staples };

  const loading =
    (settings.data === undefined && !settings.isError) ||
    (staples.data === undefined && !staples.isError);

  useEffect(() => {
    if (loading) AccessibilityInfo.announceForAccessibility("불러오는 중");
  }, [loading]);

  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
      } else {
        queries.current.settings.refetch();
        queries.current.staples.refetch();
      }
      return () => {
        setVisit((current) => current + 1);
        setDismissedErrorAt(Date.now());
      };
    }, []),
  );

  function retry() {
    if (settings.isError) settings.refetch();
    if (staples.isError) staples.refetch();
  }

  if (settings.data === undefined || staples.data === undefined) {
    const failed = !loading;
    return (
      <ReadableScroll testID="settings-screen">
        {failed ? (
          <LoadError
            onRetry={retry}
            retrying={settings.isFetching || staples.isFetching}
          />
        ) : (
          <SettingsSkeleton />
        )}
      </ReadableScroll>
    );
  }

  const refreshFailed =
    (settings.isError && settings.errorUpdatedAt > dismissedErrorAt) ||
    (staples.isError && staples.errorUpdatedAt > dismissedErrorAt);

  return (
    <ReadableScroll testID="settings-screen">
      {refreshFailed && (
        <View style={styles.notice}>
          <NoticeLine
            kind="failure"
            text={REFRESH_FAILED}
            action={{ label: "다시 시도", onPress: retry }}
          />
        </View>
      )}
      <View key={visit}>
        <SettingsForm settings={settings.data} />
        <StapleGroup view={staples.data} />
        <NotificationGroup />
      </View>
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingBottom: space.xs },
});
