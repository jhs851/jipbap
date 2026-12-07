import { DatePicker, Host } from "@expo/ui/swift-ui";
import { datePickerStyle } from "@expo/ui/swift-ui/modifiers";
import { StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { nativeAvailability } from "../ui/native-availability";
import { BMR_DATE_LABEL } from "./body-profile-messages";

type BmrDateRowProps = {
  /** YYYY-MM-DD */
  value: string;
  /** 고를 수 있는 마지막 날 (서버의 오늘) */
  today: string;
  onChange: (date: string) => void;
  /** 그 네이티브 부분이 없는 빌드·테스트에서 보일 글자 (`12.1(월)`) */
  fallbackText: string;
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
 * 기초대사량 잰 날 (design-v3 48.3): 시스템 날짜 고르기(작은 모양), 오늘보다 뒤는 고를 수 없다.
 * 라벨은 고르기의 제목으로 함께 그린다 (VoiceOver "잰 날, 2026년 12월 1일").
 */
export function BmrDateRow({
  value,
  today,
  onChange,
  fallbackText,
}: BmrDateRowProps) {
  const colors = useColors();
  if (!nativeAvailability.expoUi) {
    return (
      <View
        style={styles.row}
        accessible
        accessibilityLabel={`${BMR_DATE_LABEL}, ${fallbackText}`}
      >
        <Text style={[styles.label, { color: colors.ink }]}>
          {BMR_DATE_LABEL}
        </Text>
        <Text style={[styles.label, { color: colors.inkMuted }]}>
          {fallbackText}
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.row} testID="body-bmr-date">
      <Host matchContents={{ vertical: true }} style={styles.host}>
        <DatePicker
          title={BMR_DATE_LABEL}
          selection={localDateOf(value)}
          range={{ end: localDateOf(today) }}
          displayedComponents={["date"]}
          onDateChange={(date) => onChange(dateStringOf(date))}
          modifiers={[datePickerStyle("compact")]}
        />
      </Host>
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
  host: { flex: 1 },
  label: { ...font.body },
});
