import { Stack } from "expo-router";
import { ActivityIndicator } from "react-native";
import { useColors } from "../theme/use-colors";

type SignInToolbarProps = {
  label: string;
  /** 처리 중 표시의 VoiceOver 이름 ("로그인하는 중", "신청하는 중", "바꾸는 중") */
  busyLabel: string;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
};

/**
 * 로그인 묶음 입력 화면의 오른쪽 위 막대 강조 단추 (design-v3 31.4 로그인, 31.5 신청, 31.8 바꾸기; v2 1.7 "막대 강조 단추").
 * 내비게이션 막대에 있어 키보드에 가려지지 않는다. 처리 중이면 단추 대신 처리 중 표시.
 * 강조 단추 글자는 onAccent (qa BUG2-09: 시스템 흰 글자는 어두운 화면 밝은 accent 위 대비가 약하다).
 */
export function SignInToolbar({
  label,
  busyLabel,
  busy,
  disabled,
  onPress,
}: SignInToolbarProps) {
  const colors = useColors();
  return (
    <Stack.Toolbar placement="right" tintColor={colors.accent}>
      {busy ? (
        <Stack.Toolbar.View>
          <ActivityIndicator
            accessibilityLabel={busyLabel}
            color={colors.inkMuted}
          />
        </Stack.Toolbar.View>
      ) : (
        <Stack.Toolbar.Button
          variant="prominent"
          tintColor={colors.accent}
          style={{ color: colors.onAccent }}
          disabled={disabled}
          onPress={onPress}
        >
          {label}
        </Stack.Toolbar.Button>
      )}
    </Stack.Toolbar>
  );
}
