import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import type { IngredientUnit } from "../../../domain/ingredient.ts";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";
import { SelectRow } from "../ui/select-row";
import { UNIT_CHOICES, unitLabel } from "./ingredient-format";
import { CURRENT_UNIT, UNIT_FOOTER, UNIT_HELP } from "./ingredient-messages";

const NONE_VALUE = "none";

type IngredientUnitGroupProps = {
  /** 아직 읽지 않았으면 undefined (머리말만, 58.3-5 뼈대는 부르는 쪽) */
  unit: IngredientUnit | null;
  /** 처리 중 글자 (`확인하는 중…`, 경고창에서 바꾸는 중이면 `바꾸는 중…`). 없으면 null */
  busyLabel: string | null;
  disabled: boolean;
  failure: string | null;
  onPick: (unit: IngredientUnit | null) => void;
};

/**
 * 재료 화면의 단위 묶음 (design-v3 58.3-2): **단위** 목록에서 고르기 칸 → 숟가락 안내 줄(41.1 같은 낱말) → (실패면) 알림 줄. 꼬리말.
 * 메뉴의 지금 단위는 `checkmark`·부제 **지금 단위**·누를 수 없음 (58.6-1). 고르면 미리 보기를 읽는 동안 값 자리가 **확인하는 중…**.
 */
export function IngredientUnitGroup({
  unit,
  busyLabel,
  disabled,
  failure,
  onPick,
}: IngredientUnitGroupProps) {
  const colors = useColors();
  const current = unit ?? NONE_VALUE;
  const row =
    busyLabel !== null ? (
      <View
        key="unit"
        style={styles.busyRow}
        accessible
        accessibilityLabel={`단위, ${busyLabel}`}
        accessibilityState={{ busy: true }}
      >
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.label, { color: colors.ink }]}
        >
          단위
        </Text>
        <View style={styles.busyValue}>
          <ActivityIndicator size="small" color={colors.inkMuted} />
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.value, { color: colors.inkMuted }]}
          >
            {busyLabel}
          </Text>
        </View>
      </View>
    ) : (
      <SelectRow
        key="unit"
        label="단위"
        valueLabel={unitLabel(unit)}
        disabled={disabled}
        testID="ingredient-unit"
        options={UNIT_CHOICES.map((choice) => {
          const value = choice ?? NONE_VALUE;
          return value === current
            ? {
                label: unitLabel(choice),
                value,
                subtitle: CURRENT_UNIT,
                icon: "checkmark" as const,
                disabled: true,
              }
            : { label: unitLabel(choice), value };
        })}
        onSelect={(value) =>
          onPick(value === NONE_VALUE ? null : (value as IngredientUnit))
        }
      />
    );
  return (
    <FormGroup header="단위" footer={UNIT_FOOTER}>
      {row}
      <Text
        key="help"
        lineBreakStrategyIOS="hangul-word"
        style={[styles.help, { color: colors.inkMuted }]}
      >
        {UNIT_HELP}
      </Text>
      {failure === null ? null : (
        <View key="failure" style={styles.failure}>
          <NoticeLine kind="failure" text={failure} />
        </View>
      )}
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  busyRow: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  label: { ...font.body },
  busyValue: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: space.xxs,
  },
  value: { ...font.body, flexShrink: 1 },
  help: {
    ...font.footnote,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  failure: { paddingHorizontal: space.md, paddingVertical: space.xs },
});
