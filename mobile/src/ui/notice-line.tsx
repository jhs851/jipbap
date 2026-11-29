import { useEffect } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { type ColorToken, font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol, type SfSymbolName } from "./sf-symbol";
import { TextButton } from "./text-button";

export type NoticeKind = "failure" | "notice" | "done" | "progress";

const KIND: Record<
  NoticeKind,
  { icon: SfSymbolName | null; color: ColorToken }
> = {
  failure: { icon: "exclamationmark.circle.fill", color: "danger" },
  notice: { icon: "info.circle.fill", color: "warn" },
  done: { icon: "checkmark.circle.fill", color: "ok" },
  progress: { icon: null, color: "inkMuted" },
};

type NoticeLineProps = {
  kind: NoticeKind;
  text: string;
  action?: { label: string; onPress: () => void };
};

/**
 * 알림 줄 (docs/design-v2.md 1.11): 아이콘(글자 크기) + 4 + footnote 글자, 종류의 색.
 * 나오면 VoiceOver가 한 번 읽는다. 스스로 사라지지 않는다 (없애는 일은 부르는 쪽이 한다).
 */
export function NoticeLine({ kind, text, action }: NoticeLineProps) {
  const colors = useColors();
  const { icon, color } = KIND[kind];

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);

  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      <View style={styles.message} accessible accessibilityLabel={text}>
        {icon === null ? (
          <ActivityIndicator size="small" color={colors[color]} />
        ) : (
          <SfSymbol
            name={icon}
            size={font.footnote.fontSize}
            color={colors[color]}
          />
        )}
        <Text style={[styles.text, { color: colors[color] }]}>{text}</Text>
      </View>
      {action !== undefined && (
        <TextButton
          label={action.label}
          onPress={action.onPress}
          textStyle="footnote"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.xs },
  message: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xxs,
  },
  text: { ...font.footnote, flex: 1 },
});
