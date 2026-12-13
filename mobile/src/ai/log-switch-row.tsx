import {
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { LOG_SWITCH_LABEL } from "./log-consent-messages";

type LogSwitchRowProps = {
  value: boolean;
  /** 누를 수 없음: 라벨 inkDisabled + 시스템 비활성 스위치 (v2 14.5 상태 표) */
  disabled: boolean;
  /** 라벨 아래 4의 줄 (footnote inkMuted). VoiceOver는 이름 뒤에 이어 읽는다 */
  labelNote?: string;
  /** VoiceOver 이름 (시트는 "…, 선택 항목") */
  accessibilityLabel: string;
  accessibilityHint?: string;
  onValueChange: (value: boolean) => void;
  testID: string;
};

/**
 * 말로 시키기 기록 스위치 칸 (design-v3 33.2 6-1 스위치 칸, v2 14.5 기록 묶음 칸): 왼쪽 라벨 `body`, 오른쪽 시스템 스위치(켬 색 accent).
 * 안쪽 위아래 size.valueRowInset 11·좌우 16, 최소 44. 스위치만 누르는 곳이다 (칸을 눌러도 바뀌지 않는다).
 * 배율 1.5 이상이면 스위치가 라벨 아래 4, 왼쪽 끝 (v2 1.5 쌓기).
 */
export function LogSwitchRow({
  value,
  disabled,
  labelNote,
  accessibilityLabel,
  accessibilityHint,
  onValueChange,
  testID,
}: LogSwitchRowProps) {
  const colors = useColors();
  const { fontScale: scale } = useWindowDimensions();
  const stacked = scale >= fontScale.stackAt;
  return (
    <View style={[styles.row, stacked && styles.stacked]}>
      <View style={styles.labels}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[
            styles.label,
            { color: disabled ? colors.inkDisabled : colors.ink },
          ]}
        >
          {LOG_SWITCH_LABEL}
        </Text>
        {labelNote !== undefined && (
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.note, { color: colors.inkMuted }]}
          >
            {labelNote}
          </Text>
        )}
      </View>
      <Switch
        accessibilityLabel={
          labelNote === undefined
            ? accessibilityLabel
            : `${accessibilityLabel}, ${labelNote}`
        }
        accessibilityHint={accessibilityHint}
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ true: colors.accent }}
        testID={testID}
        // RN의 iOS Switch는 기본 alignSelf: "flex-start"라 나란한 줄에서는 가운데로 되돌린다 (rating-reminder-rows.tsx와 같다)
        style={stacked ? undefined : styles.switchCentered}
      />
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
    paddingVertical: size.valueRowInset,
  },
  stacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: space.xxs,
  },
  labels: { flexShrink: 1, flexGrow: 1, gap: space.xxs },
  label: { ...font.body },
  note: { ...font.footnote },
  switchCentered: { alignSelf: "center" },
});
