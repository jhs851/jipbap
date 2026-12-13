import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { TextButton } from "../ui/text-button";
import {
  PHOTO_FILL_DISABLED_LABEL,
  PHOTO_FILL_DISABLED_READER,
  PHOTO_FILL_HINT,
  PHOTO_FILL_LABEL,
  PHOTO_FILL_NEEDS_UNIT,
  READING,
  READING_LONG,
  STOP,
} from "./photo-fill-messages";

type PhotoFillCellProps = {
  /** 단위를 고르기 전: 누를 수 없음 + 칸 아래 안내 (60.1) */
  needsUnit: boolean;
  /** AI 꺼짐: 글자로 구분 (60.1, v2 14.3 막대와 같은 꼴). 누르면 경고창 */
  aiDisabled: boolean;
  /** 이 재료 줄의 사진을 읽는 중 (60.3) */
  reading: { long: boolean } | null;
  /** 다른 일(저장·계산·다른 줄의 읽기)로 막힘 */
  blocked: boolean;
  onPress: () => void;
  onStop: () => void;
};

/**
 * 새 재료 묶음의 "사진으로 채우기" 칸 (docs/design-v3/30-photo-nutrition.md 60.1·60.3): v2 15.1 "재료로 계산" 칸과 같은 꼴,
 * `camera` + 8 + 글자(body accent), 칸 전체가 단추, 최소 44. 읽는 중에는 처리 중 표시 + 글자, 오른쪽 끝에 그만두기.
 */
export function PhotoFillCell({
  needsUnit,
  aiDisabled,
  reading,
  blocked,
  onPress,
  onStop,
}: PhotoFillCellProps) {
  const colors = useColors();

  if (reading !== null) {
    const text = reading.long ? READING_LONG : READING;
    return (
      <View style={styles.row}>
        <View
          style={styles.content}
          accessible
          accessibilityLabel={text}
          accessibilityState={{ busy: true }}
        >
          <ActivityIndicator size="small" color={colors.inkMuted} />
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.text, { color: colors.inkMuted }]}
          >
            {text}
          </Text>
        </View>
        <TextButton label={STOP} textStyle="footnote" onPress={onStop} />
      </View>
    );
  }

  const tint = needsUnit
    ? colors.inkDisabled
    : aiDisabled
      ? colors.inkMuted
      : colors.accent;
  const disabled = needsUnit || blocked;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          aiDisabled ? PHOTO_FILL_DISABLED_READER : PHOTO_FILL_LABEL
        }
        accessibilityHint={disabled || aiDisabled ? undefined : PHOTO_FILL_HINT}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        testID="photo-fill-cell"
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: colors.surfaceMuted },
        ]}
      >
        <SfSymbol name="camera" textStyle="body" color={tint} />
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.text, { color: tint }]}
        >
          {aiDisabled ? PHOTO_FILL_DISABLED_LABEL : PHOTO_FILL_LABEL}
        </Text>
      </Pressable>
      {needsUnit && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.help, { color: colors.inkMuted }]}
        >
          {PHOTO_FILL_NEEDS_UNIT}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  content: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  text: { ...font.body, flexShrink: 1 },
  help: {
    ...font.footnote,
    paddingHorizontal: space.md,
    paddingBottom: space.xs,
  },
});
