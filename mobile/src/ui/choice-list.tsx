import { Fragment } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "./sf-symbol";

type ChoiceListProps<Value extends string> = {
  options: readonly { label: string; value: Value }[];
  /** 아직 고르지 않았으면 null (체크 없음, design-v3 48.6) */
  value: Value | null;
  onChange: (value: Value) => void;
  disabled?: boolean;
  testID?: string;
};

/**
 * 고르기 목록 (v2 1.7, design-v3 37.1): 묶음 목록의 칸 하나가 고를 거리 하나. 칸 최소 44, 왼쪽 글자(body ink),
 * 고른 칸만 오른쪽 끝 checkmark(body 크기, 600, accent). 칸 전체가 누르는 곳. 서버를 부르지 않고 진동도 없다.
 * VoiceOver: 역할 단추, 고른 칸은 "선택됨". 묶음(FormGroup) 안에 넣는다. 칸 사이 구분선은 글자 시작점부터.
 */
export function ChoiceList<Value extends string>({
  options,
  value,
  onChange,
  disabled = false,
  testID,
}: ChoiceListProps<Value>) {
  const colors = useColors();
  return (
    <View testID={testID}>
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <Fragment key={option.value}>
            {index > 0 && (
              <View
                style={[styles.separator, { backgroundColor: colors.line }]}
              />
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={option.label}
              accessibilityState={{ selected, disabled }}
              disabled={disabled}
              onPress={() => {
                if (!selected) onChange(option.value);
              }}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: colors.surfaceMuted },
              ]}
            >
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[
                  styles.label,
                  { color: disabled ? colors.inkDisabled : colors.ink },
                ]}
              >
                {option.label}
              </Text>
              {selected && (
                <SfSymbol
                  name="checkmark"
                  textStyle="body"
                  weight="semibold"
                  color={disabled ? colors.inkDisabled : colors.accent}
                />
              )}
            </Pressable>
          </Fragment>
        );
      })}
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
    paddingVertical: space.xs,
  },
  label: { ...font.body, flex: 1 },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
});
