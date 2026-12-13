import type { ReactElement } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { NutritionField } from "../../../domain/ingredient-nutrition.ts";
import { type Colors, font, size, space } from "../theme/tokens";
import { FormFieldError } from "../ui/form-field-error";
import { NoticeLine } from "../ui/notice-line";
import { NumberInputRow } from "../ui/number-input-row";
import { TextInputRow } from "../ui/text-input-row";
import type { LineDraft, NutritionDraft } from "./recipe-draft";
import { AI_INGREDIENT_NOTICE } from "./recipe-draft-messages";
import type { LineMessages } from "./recipe-errors";
import { formatBasis } from "./recipe-format";

const FIELDS: readonly {
  field: NutritionField;
  label: string;
  unit: string;
}[] = [
  { field: "kcal", label: "칼로리", unit: "kcal" },
  { field: "proteinG", label: "단백질", unit: "g" },
  { field: "carbG", label: "탄수화물", unit: "g" },
  { field: "fatG", label: "지방", unit: "g" },
];

type Options = {
  prefix: string;
  line: LineDraft;
  errors: LineMessages;
  disabled: boolean;
  colors: Colors;
  onChange: (patch: Partial<LineDraft>) => void;
  /** 영양 기준 바로 아래의 사진으로 채우기 칸과 결과 줄 (design-v3 60.1). 그릴 수 없는 빌드면 빈 목록 */
  photoRows: readonly (ReactElement | null)[];
};

/**
 * 새 재료 만들기의 영양 칸들 (docs/design-v2.md 15.6): 영양 기준(보기 전용) → (사진으로 채우기 → 결과 줄들, design-v3 60.1) → 칼로리 → 단백질 → 탄수화물 → 지방 → 출처 → 안내 줄.
 * 재료 묶음(FormGroup)이 칸마다 구분선을 그으므로 부품 하나가 아니라 칸 목록으로 돌려준다.
 */
export function newIngredientNutritionRows({
  prefix,
  line,
  errors,
  disabled,
  colors,
  onChange,
  photoRows,
}: Options): (ReactElement | null)[] {
  const basis =
    line.unit === "" || line.unit === "none"
      ? null
      : `${formatBasis(line.unit)}당`;
  const setNutrition = (patch: Partial<NutritionDraft>) =>
    onChange({ nutrition: { ...line.nutrition, ...patch } });
  const errorOf = (key: keyof LineMessages) => {
    const message = errors[key];
    return message === undefined ? null : (
      <FormFieldError key={`${key}-error`} message={message} />
    );
  };

  return [
    // 말로 시키기 초안의 새 재료: 영양 기준 칸 바로 위 (15.6, 19.3). 칸을 고쳐도 남는다
    line.aiNutrition ? (
      <View key="aiNutrition" style={styles.notice}>
        <NoticeLine kind="notice" text={AI_INGREDIENT_NOTICE} />
      </View>
    ) : null,
    <View
      key="nutritionBasis"
      style={styles.staticRow}
      accessible
      accessibilityLabel={`${prefix} 영양 기준, ${basis ?? "단위를 고르면 정해집니다"}`}
    >
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.label, { color: colors.ink }]}
      >
        영양 기준
      </Text>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.value, { color: colors.inkMuted }]}
      >
        {basis ?? "단위를 고르면 정해집니다"}
      </Text>
    </View>,
    ...photoRows,
    ...FIELDS.flatMap(({ field, label, unit }) => [
      <NumberInputRow
        key={field}
        label={label}
        accessibilityLabel={`${prefix} ${basis === null ? "" : `${basis} `}${label}`}
        value={line.nutrition[field]}
        onChangeText={(value) => setNutrition({ [field]: value })}
        placeholder="비워 둘 수 있음"
        unit={unit}
        decimal
        editable={!disabled}
        invalid={errors[field] !== undefined}
      />,
      errorOf(field),
    ]),
    <TextInputRow
      key="nutritionSource"
      accessibilityLabel={`${prefix} 영양 출처`}
      placeholder="예: 제품 포장 표기"
      value={line.nutritionSource}
      onChangeText={(nutritionSource) => onChange({ nutritionSource })}
      editable={!disabled}
      invalid={errors.nutritionSource !== undefined}
    />,
    errorOf("nutritionSource"),
    <Text
      lineBreakStrategyIOS="hangul-word"
      key="nutritionHelp"
      style={[styles.help, { color: colors.inkMuted }]}
    >
      네 칸은 모두 넣거나 모두 비워 주세요. 저장한 뒤에는 이 재료의 영양 값을
      고칠 수 없습니다.
    </Text>,
  ];
}

const styles = StyleSheet.create({
  staticRow: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  label: { ...font.body },
  value: { ...font.body, flex: 1, textAlign: "right" },
  notice: { paddingHorizontal: space.md, paddingVertical: space.xs },
  help: {
    ...font.footnote,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
});
