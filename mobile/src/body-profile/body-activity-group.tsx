import { Fragment, type ReactNode, type Ref } from "react";
import {
  type HostInstance,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { BodyActivity } from "../../../domain/body-profile.ts";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { SfSymbol } from "../ui/sf-symbol";
import { ACTIVITY_OPTIONS, LABEL } from "./body-profile-messages";

type BodyActivityGroupProps = {
  value: BodyActivity | null;
  onChange: (activity: BodyActivity) => void;
  /** 묶음 아래 오류 줄 (없으면 null) */
  error: ReactNode;
  /** 칸 이름 줄(머리말 **활동량**)을 잴 뷰 (오류 칸으로 가는 스크롤, 48.3 "스크롤 자리") */
  fieldRef: Ref<HostInstance>;
  disabled: boolean;
};

/**
 * 활동량 (design-v3 48.3): 고르기 칸 셋, 하나만. 칸마다 제목(body ink) + 4 + 설명(footnote inkMuted),
 * 고른 칸 오른쪽 checkmark(accent, 큰 글자에서는 오른쪽 위). 처음에는 아무것도 고르지 않음.
 * 계수 숫자는 보이지 않는다. VoiceOver "앉아서 지냄, 앉아서 일하고 …, 선택됨".
 */
export function BodyActivityGroup({
  value,
  onChange,
  error,
  fieldRef,
  disabled,
}: BodyActivityGroupProps) {
  const colors = useColors();
  return (
    <FormGroup header={LABEL.activity} headerRef={fieldRef}>
      <View testID="body-activity">
        {ACTIVITY_OPTIONS.map((option, index) => {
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
                accessibilityLabel={`${option.title}, ${option.description}`}
                accessibilityState={{ selected, disabled }}
                disabled={disabled}
                onPress={() => onChange(option.value)}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <View style={styles.text}>
                  <Text
                    lineBreakStrategyIOS="hangul-word"
                    style={[styles.title, { color: colors.ink }]}
                  >
                    {option.title}
                  </Text>
                  <Text
                    lineBreakStrategyIOS="hangul-word"
                    style={[styles.description, { color: colors.inkMuted }]}
                  >
                    {option.description}
                  </Text>
                </View>
                {selected && (
                  <SfSymbol
                    name="checkmark"
                    textStyle="body"
                    weight="semibold"
                    color={colors.accent}
                  />
                )}
              </Pressable>
            </Fragment>
          );
        })}
      </View>
      {error}
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm - space.xxs,
  },
  text: { flex: 1, gap: space.xxs },
  title: { ...font.body },
  description: { ...font.footnote },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
});
