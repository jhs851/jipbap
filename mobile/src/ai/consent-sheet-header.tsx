import { StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { CONSENT_SHEET_TITLE } from "./ai-messages";

/** 동의 시트 위쪽 막대 (33.2): 가운데 제목 **AI 사용 동의**. 닫기 단추는 없다 (아래로 쓸어 닫기 = 동의하지 않음) */
export function ConsentSheetHeader() {
  const colors = useColors();
  return (
    <View style={styles.header}>
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: colors.ink }]}
      >
        {CONSENT_SHEET_TITLE}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: size.hit,
    justifyContent: "center",
    paddingHorizontal: space.md,
    paddingTop: space.xs,
  },
  title: { ...font.headline, textAlign: "center" },
});
