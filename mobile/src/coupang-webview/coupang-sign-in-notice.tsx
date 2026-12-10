import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  type HostInstance,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { font, layout, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { COUPANG_SIGN_IN_TEXT } from "./coupang-sign-in-messages";

/** 안내 띠 최대 높이: 창 높이 대비 (54.6·54.13 자리 값) */
const MAX_HEIGHT_RATIO = 0.3;

type CoupangSignInNoticeProps = {
  purpose: "cart" | "save";
};

/**
 * 쿠팡 로그인 판의 안내 띠 (design-v3 54.6). 글 넷, 창 높이의 30%까지이고 넘치면 띠 안에서 스크롤한다.
 * 넓은 배치에서 글은 한 칸 폭(672 × 글자 배율) 가운데, 바탕은 창 폭 전체(54.4).
 * 나타나면 VoiceOver 초점을 첫 줄로 옮긴다(54.11).
 */
export function CoupangSignInNotice({ purpose }: CoupangSignInNoticeProps) {
  const colors = useColors();
  const { height, fontScale } = useWindowDimensions();
  const firstLine = useRef<HostInstance>(null);

  useEffect(() => {
    const handle = findNodeHandle(firstLine.current);
    if (typeof handle === "number") {
      AccessibilityInfo.setAccessibilityFocus(handle);
    }
  }, []);

  const lines = [
    COUPANG_SIGN_IN_TEXT.lead[purpose],
    ...COUPANG_SIGN_IN_TEXT.notes,
  ];
  return (
    <View
      style={[
        styles.band,
        {
          backgroundColor: colors.surface,
          borderBottomColor: colors.line,
          maxHeight: height * MAX_HEIGHT_RATIO,
        },
      ]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { maxWidth: layout.readableMax * fontScale },
        ]}
        testID="coupang-sign-in-notice"
      >
        {lines.map((line, index) => (
          <Text
            key={line}
            ref={index === 0 ? firstLine : undefined}
            style={[styles.line, { color: colors.inkMuted }]}
            lineBreakStrategyIOS="hangul-word"
          >
            {line}
          </Text>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  content: {
    width: "100%",
    alignSelf: "center",
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    gap: space.xxs,
  },
  line: {
    ...font.footnote,
  },
});
