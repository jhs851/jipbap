import { useFocusEffect, useNavigation } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AiGroup } from "../ai/ai-group";
import { LogConsentGroup } from "../ai/log-consent-group";
import { clearSettingsAppliedNotice } from "../assistant/settings-applied-notice";
import { useBottomAccessoryInset } from "../navigation/bottom-accessory-inset";
import { REFRESH_FAILED } from "../plan/plan-messages";
import { scrollContentYBelowHeader } from "../plan/plan-scroll";
import { space } from "../theme/tokens";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { useReduceMotion } from "../ui/use-reduce-motion";
import { windowBox } from "../ui/window-box";
import { AccountGroup } from "./account-group";
import { IngredientEntryGroup } from "./ingredient-entry-group";
import { NotificationGroup } from "./notification-group";
import { SettingsForm } from "./settings-form";
import { useSettings, useStaples } from "./settings-requests";
import { SettingsRevealContext } from "./settings-reveal-context";
import { SettingsSkeleton } from "./settings-skeleton";
import { StapleGroup } from "./staple-group";

/**
 * 설정 화면 (docs/design-v2.md 5장, F2-12). 큰 제목, 막대 단추 없음, 당겨서 새로 고침 없음 (입력 화면).
 * - 다시 나타나면(탭을 옮겼다 돌아오거나 앱이 다시 앞으로) 서버 값을 다시 읽는다 (5.1, 5.4).
 * - 다른 탭으로 떠나면 저장하지 않은 입력·오류 문구·알림을 버린다: 안쪽을 새로 그려 저장된 값에서 다시 시작한다 (5.3).
 *   말로 시키기 시트가 위에 뜬 것은 떠난 것이 아니라 그대로 둔다.
 *   넓은 배치에서 접고 펴는 것은 떠나는 것이 아니라 그대로 남는다 (5.6).
 */
export function SettingsScreen() {
  const settings = useSettings();
  const staples = useStaples();
  const navigation = useNavigation();
  const [visit, setVisit] = useState(0);
  const [dismissedErrorAt, setDismissedErrorAt] = useState(0);
  const firstFocus = useRef(true);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const headerHeight = useHeaderHeight();
  const { height: windowHeight } = useWindowDimensions();
  const screenInsets = useSafeAreaInsets();
  const accessoryInset = useBottomAccessoryInset();
  const reduceMotion = useReduceMotion();
  // 안쪽(저장 단추가 맡는 부분)이 스크롤 내용 맨 위에서 떨어진 거리 (알림 줄이 위에 있으면 그만큼)
  const formTop = useRef(0);
  const queries = useRef({ settings, staples });
  queries.current = { settings, staples };

  const loading =
    (settings.data === undefined && !settings.isError) ||
    (staples.data === undefined && !staples.isError);

  useEffect(() => {
    if (loading) AccessibilityInfo.announceForAccessibility("불러오는 중");
  }, [loading]);

  // 다시 나타나면(탭을 옮겼다 돌아오거나 시트를 닫거나 앱이 다시 앞으로) 서버 값을 다시 읽는다 (5.1, 5.4)
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      queries.current.settings.refetch();
      queries.current.staples.refetch();
    }, []),
  );

  // 다른 탭으로 떠나면 입력을 버린다 (5.3). 이 탭 위에 뜬 말로 시키기 시트(talk)는 떠난 것이 아니라 버리지 않는다:
  // 버리면 시트 뒤에서 안쪽을 새로 그리며 숫자 칸이 빈 회색으로 보였다 (F2-35 fe 발견).
  // 그래서 이 화면이 가려질 때가 아니라 설정 탭 자체가 떠날 때(탭 막대의 blur)만 버린다.
  useEffect(() => {
    const tab = navigation.getParent();
    if (tab === undefined) return;
    return tab.addListener("blur", () => {
      setVisit((current) => current + 1);
      clearSettingsAppliedNotice();
      setDismissedErrorAt(Date.now());
    });
  }, [navigation]);

  // 묶음 안 알림 줄의 아래 끝이 말로 시키기 막대 위(+ 16)에 오게 스크롤한다. 이미 보이면 그대로 (v2 14.5, design-v3 58.0)
  async function revealNotice(view: HostInstance) {
    const scroll = scrollRef.current;
    const content = scroll?.getInnerViewRef() ?? null;
    if (scroll === null || content === null) return;
    const [frame, inner, box] = await Promise.all([
      windowBox(scroll),
      windowBox(content),
      windowBox(view),
    ]);
    const visibleBottom =
      windowHeight - screenInsets.bottom - accessoryInset - space.md;
    const overflow = box.y + box.height - visibleBottom;
    if (overflow <= 0) return;
    // 내용의 위 끝은 창에서 (스크롤 틀 위 끝 − 지금 y)에 있다
    scroll.scrollTo({
      y: frame.y - inner.y + overflow,
      animated: !reduceMotion,
    });
  }

  function retry() {
    if (settings.isError) settings.refetch();
    if (staples.isError) staples.refetch();
  }

  if (settings.data === undefined || staples.data === undefined) {
    const failed = !loading;
    return (
      <ReadableScroll testID="settings-screen">
        <AccountGroup />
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
    <SettingsRevealContext value={(view) => void revealNotice(view)}>
      <ReadableScroll testID="settings-screen" scrollRef={scrollRef}>
        <AccountGroup />
        {refreshFailed && (
          <View style={styles.notice}>
            <NoticeLine
              kind="failure"
              text={REFRESH_FAILED}
              action={{ label: "다시 시도", onPress: retry }}
            />
          </View>
        )}
        <View
          key={visit}
          onLayout={(event) => {
            formTop.current = event.nativeEvent.layout.y;
          }}
        >
          <SettingsForm
            settings={settings.data}
            onScrollTo={(y) =>
              // 오류 칸의 묶음이 내비게이션 막대 바로 아래 + 8에 오게 (5.3)
              scrollContentYBelowHeader(
                scrollRef.current,
                formTop.current + y,
                headerHeight,
                space.xs,
                true,
              )
            }
          />
          <StapleGroup view={staples.data} />
          <IngredientEntryGroup />
          <NotificationGroup />
          <AiGroup />
          <LogConsentGroup />
        </View>
      </ReadableScroll>
    </SettingsRevealContext>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingBottom: space.xs },
});
