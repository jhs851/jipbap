import { DatePicker, Host } from "@expo/ui/swift-ui";
import { datePickerStyle, labelsHidden } from "@expo/ui/swift-ui/modifiers";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { nativeAvailability } from "./native-availability";

type DatePickerRowProps = {
  label: string;
  /** YYYY-MM-DD */
  value: string;
  /** 고를 수 있는 마지막 날 (서버의 오늘) */
  today: string;
  onChange: (date: string) => void;
  /** 그 네이티브 부분이 없는 빌드·테스트에서 보일 글자 (`12.1(월)`) */
  fallbackText: string;
  testID?: string;
};

/** YYYY-MM-DD를 기기 시간대의 그날 0시로. 문자열을 Date로 바로 읽으면 UTC 0시라 하루가 밀릴 수 있다 */
function localDateOf(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function dateStringOf(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * 날짜 고르기 칸 (design-v3 48.3 잰 날, 49.3 몸무게 날짜): 시스템 날짜 고르기(작은 모양), 오늘보다 뒤는 고를 수 없다.
 * 라벨은 고르기의 제목으로 함께 그린다 (VoiceOver "잰 날, 2026년 12월 1일").
 * 글자 배율 1.5 이상이면 숫자 칸처럼 라벨 아래 줄에 고르기를 왼쪽 정렬로 둔다 (48.6, 라벨이 한 글자씩 갈리지 않게).
 */
export function DatePickerRow({
  label,
  value,
  today,
  onChange,
  fallbackText,
  testID,
}: DatePickerRowProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  if (!nativeAvailability.expoUi) {
    return (
      <View
        style={[styles.row, stacked && styles.stacked]}
        accessible
        accessibilityLabel={`${label}, ${fallbackText}`}
        testID={testID}
      >
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.label, { color: colors.ink }]}
        >
          {label}
        </Text>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.label, { color: colors.inkMuted }]}
        >
          {fallbackText}
        </Text>
      </View>
    );
  }
  const picker = (
    <Host
      matchContents={stacked ? true : { vertical: true }}
      style={stacked ? undefined : styles.host}
    >
      <DatePicker
        title={label}
        selection={localDateOf(value)}
        range={{ end: localDateOf(today) }}
        displayedComponents={["date"]}
        onDateChange={(date) => onChange(dateStringOf(date))}
        modifiers={
          stacked
            ? [datePickerStyle("compact"), labelsHidden()]
            : [datePickerStyle("compact")]
        }
      />
    </Host>
  );
  if (!stacked) {
    return (
      <View style={styles.row} testID={testID}>
        {picker}
      </View>
    );
  }
  return (
    <View style={[styles.row, styles.stacked]} testID={testID}>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.label, { color: colors.ink }]}
        importantForAccessibility="no"
        accessibilityElementsHidden
      >
        {label}
      </Text>
      {picker}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.md,
  },
  stacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: space.xxs,
    paddingVertical: space.xs,
  },
  host: { flex: 1 },
  label: { ...font.body },
});
