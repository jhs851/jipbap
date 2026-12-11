import { useEffect } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { font, fontWeight } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import type { SaveBarContent } from "./coupang-save-model";

type CoupangSaveBarTextProps = {
  content: SaveBarContent;
  /** 글자 배율 1.5 이상에서 쌓았으면 문장 줄 수를 묶지 않는다(막대 안 스크롤) */
  stacked: boolean;
};

/** 바뀌면 한 번 읽는 첫 줄 (55.4). 처리 중·실패는 알림 줄이 스스로 읽는다 */
function announcementOf(content: SaveBarContent): string | null {
  if (content.kind === "statement") return content.text;
  if (content.kind === "product") return content.spoken;
  return null;
}

/**
 * 저장 막대 왼쪽 글 덩어리 (design-v3 55.14-3): 라벨 footnote inkMuted 1줄 + 이름 subheadline 600 ink 1줄(끝 줄임),
 * 라벨이 없는 상태는 문장 하나 footnote 최대 2줄, 처리 중·실패는 알림 줄. 이름은 VoiceOver가 줄이지 않고 읽는다.
 */
export function CoupangSaveBarText({
  content,
  stacked,
}: CoupangSaveBarTextProps) {
  const colors = useColors();
  const announcement = announcementOf(content);

  useEffect(() => {
    if (announcement !== null) {
      AccessibilityInfo.announceForAccessibility(announcement);
    }
  }, [announcement]);

  switch (content.kind) {
    case "progress":
    case "failure":
      return (
        <NoticeLine
          kind={content.kind === "progress" ? "progress" : "failure"}
          text={content.text}
        />
      );
    case "statement":
      return (
        <Text
          lineBreakStrategyIOS="hangul-word"
          numberOfLines={stacked ? undefined : 2}
          accessibilityLabel={content.text}
          style={[styles.label, { color: colors.inkMuted }]}
        >
          {content.text}
        </Text>
      );
    case "product":
      return (
        <View accessible accessibilityLabel={content.spoken}>
          <Text
            numberOfLines={1}
            style={[styles.label, styles.tabular, { color: colors.inkMuted }]}
          >
            {content.label}
          </Text>
          <Text numberOfLines={1} style={[styles.name, { color: colors.ink }]}>
            {content.name}
          </Text>
        </View>
      );
  }
}

const styles = StyleSheet.create({
  label: { ...font.footnote },
  tabular: { fontVariant: ["tabular-nums"] },
  name: { ...font.subheadline, fontWeight: fontWeight.semibold },
});
