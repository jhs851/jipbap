import {
  Dimensions,
  PixelRatio,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { font, layout, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { useWindowSizeBadgeVisible } from "./window-size-badge-toggle";

/**
 * 개발용 빌드에서만 보이는 창 크기 표시 (docs/design-v2.md 8장 13·14번: iPhone Duo의 실제 pt를 잰다).
 * 운영 빌드에는 나오지 않는다: 부르는 쪽이 `__DEV__`일 때만 그린다.
 * 기본은 숨김이다 (막대 단추를 가리므로). 개발 메뉴의 "크기 표시 켜기/끄기"로 켠다 (window-size-badge-toggle.ts).
 *
 * - 창: `useWindowDimensions()` (접고 펼 때마다 다시 그린다)
 * - 화면: `Dimensions.get("screen")` (창과 다르면 레일·Split View 등으로 창이 화면보다 작다는 뜻)
 * - 배율: `PixelRatio.get()`, 글자 배율 `fontScale`
 * - 안전 영역: 위·오른쪽·아래·왼쪽
 * - 배치: React Native는 가로 크기 등급(size class)을 주지 않으므로 1.16의 대비 값(창 폭 600 이상이면 넓은 배치)으로 판단한 결과
 *
 * 누르지 못하게 둔다(pointerEvents="none"). 밑의 화면을 막지 않는다.
 */
export function WindowSizeBadge() {
  const visible = useWindowSizeBadgeVisible();
  const window = useWindowDimensions();
  const screen = Dimensions.get("screen");
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const wide = window.width - insets.left - insets.right >= layout.wideAtWidth;

  if (!visible) return null;

  const lines = [
    `창 ${round(window.width)} × ${round(window.height)} pt`,
    `화면 ${round(screen.width)} × ${round(screen.height)} pt · 배율 ${PixelRatio.get()} · 글자 ${round(window.fontScale)}`,
    `안전 영역 위 ${round(insets.top)} 오 ${round(insets.right)} 아래 ${round(insets.bottom)} 왼 ${round(insets.left)}`,
    `배치 ${wide ? "넓은" : "좁은"} (크기 등급 못 읽음, 폭 ${layout.wideAtWidth} 기준)`,
  ];

  return (
    <View
      pointerEvents="none"
      testID="dev-window-size-badge"
      style={[
        styles.badge,
        {
          top: insets.top,
          left: insets.left + space.md,
          right: insets.right + space.md,
          backgroundColor: colors.surfaceMuted,
        },
      ]}
    >
      {lines.map((line) => (
        <Text
          lineBreakStrategyIOS="hangul-word"
          key={line}
          style={[styles.line, { color: colors.ink }]}
        >
          {line}
        </Text>
      ))}
    </View>
  );
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

const styles = StyleSheet.create({
  badge: {
    position: "absolute",
    paddingHorizontal: space.xs,
    paddingVertical: space.xxs,
  },
  line: {
    ...font.caption1,
    fontVariant: ["tabular-nums"],
  },
});
