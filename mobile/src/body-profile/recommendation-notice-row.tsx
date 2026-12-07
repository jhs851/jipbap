import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { TextButton } from "../ui/text-button";

type RecommendationNoticeRowProps = {
  text: string;
  /** warn: `info.circle.fill` `warn` (알림·경고), danger: `exclamationmark.circle.fill` `danger` (저장 불가) */
  tone: "warn" | "danger";
  /** 칸 안 아래의 글자 버튼 (목표 새로 정하기, 기초대사량 고치기) */
  action?: { label: string; onPress: () => void; testID?: string };
  testID?: string;
};

/**
 * 추천 기준 화면의 알림·경고·저장 불가 칸 (design-v3 48.4 2~4번): 아이콘 + 8 + 글 `subheadline` `ink`.
 * 경고는 아이콘 모양과 글로 알리고 색은 거든다. 글자 버튼이 있으면 글 아래.
 */
export function RecommendationNoticeRow({
  text,
  tone,
  action,
  testID,
}: RecommendationNoticeRowProps) {
  const colors = useColors();
  return (
    <View style={styles.row} testID={testID}>
      <View style={styles.message} accessible accessibilityLabel={text}>
        <SfSymbol
          name={
            tone === "warn" ? "info.circle.fill" : "exclamationmark.circle.fill"
          }
          textStyle="subheadline"
          color={colors[tone]}
        />
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.text, { color: colors.ink }]}
        >
          {text}
        </Text>
      </View>
      {action !== undefined && (
        <View style={styles.action} testID={action.testID}>
          <TextButton label={action.label} onPress={action.onPress} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  message: { flexDirection: "row", alignItems: "flex-start", gap: space.xs },
  text: { ...font.subheadline, flex: 1 },
  action: { alignItems: "flex-start" },
});
