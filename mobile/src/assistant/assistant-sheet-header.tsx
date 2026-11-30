import { StyleSheet, Text, View } from "react-native";
import { font, size } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { SfSymbol } from "../ui/sf-symbol";
import { SHEET_TITLE } from "./assistant-messages";

type AssistantSheetHeaderProps = {
  onClose: () => void;
  /** 적용 중에는 닫을 수 없다 (16.8, 1.12) */
  closeDisabled: boolean;
};

/** 시트 위쪽 막대 (docs/design-v2.md 16.2): 가운데 제목 **말로 시키기**, 오른쪽 닫기(`xmark`, VoiceOver "닫기"). */
export function AssistantSheetHeader({
  onClose,
  closeDisabled,
}: AssistantSheetHeaderProps) {
  const colors = useColors();
  return (
    <View style={styles.header}>
      <View style={styles.side} />
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: colors.ink }]}
      >
        {SHEET_TITLE}
      </Text>
      <FadePressable
        accessibilityRole="button"
        accessibilityLabel="닫기"
        accessibilityState={{ disabled: closeDisabled }}
        disabled={closeDisabled}
        onPress={onClose}
        testID="assistant-close"
        style={styles.close}
      >
        <SfSymbol
          name="xmark"
          size={size.iconButton}
          color={closeDisabled ? colors.inkDisabled : colors.accent}
        />
      </FadePressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: size.hit,
    flexDirection: "row",
    alignItems: "center",
  },
  side: { width: size.hit },
  title: { ...font.headline, flex: 1, textAlign: "center" },
  close: {
    width: size.hit,
    height: size.hit,
    alignItems: "center",
    justifyContent: "center",
  },
});
