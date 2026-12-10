import {
  ActivityIndicator,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type AdminSwitchRowProps = {
  label: string;
  /** VoiceOver 이름: 묶음마다 같은 라벨이 되풀이되므로 이름을 붙인다 ("{이름} AI", "{이름} 쿠팡 자동 담기") */
  accessibilityLabel: string;
  value: boolean;
  /** 보내는 중: 스위치는 새 값 모습이고 앞 8에 작은 처리 중 표시 (32.4) */
  pending: boolean;
  disabled: boolean;
  onValueChange: (next: boolean) => void;
  testID: string;
};

/**
 * 사용자 묶음의 스위치 칸 (design-v3 32.4 칸 2 AI, 칸 4 쿠팡 자동 담기). 왼쪽 라벨 `body`, 오른쪽 iOS 스위치(`accent`).
 * 큰 글자에서는 라벨만 줄을 바꾸고 스위치는 오른쪽 그대로 (시스템 스위치는 커지지 않는다).
 */
export function AdminSwitchRow({
  label,
  accessibilityLabel,
  value,
  pending,
  disabled,
  onValueChange,
  testID,
}: AdminSwitchRowProps) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.label, { color: colors.ink }]}
      >
        {label}
      </Text>
      {pending && <ActivityIndicator size="small" color={colors.inkMuted} />}
      <Switch
        accessibilityLabel={accessibilityLabel}
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ true: colors.accent }}
        testID={testID}
        style={styles.switchCentered}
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
  },
  label: { ...font.body, flex: 1 },
  // RN iOS Switch의 기본 alignSelf flex-start를 나란한 줄에서 가운데로 (rating-reminder-rows와 같다)
  switchCentered: { alignSelf: "center" },
});
