import { StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { ChoiceList } from "../ui/choice-list";
import { FormFieldError } from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { MEAL_CHOICE_LABELS, type MealChoice } from "./recipe-draft";

const ADD_ORDER: readonly MealChoice[] = [
  "lunch_dinner",
  "lunch",
  "dinner",
  "snack",
];
const EDIT_ORDER: readonly MealChoice[] = ["lunch_dinner", "lunch", "dinner"];

const ADD_FOOTER =
  "새로 짜기와 교체는 고른 끼니에만 이 레시피를 넣습니다. 간식으로 만든 레시피는 나중에 점심·저녁으로 바꿀 수 없습니다.";
const EDIT_FOOTER =
  "끼니를 바꿔도 이미 식단에 들어간 끼니는 그대로입니다. 다음 새로 짜기와 교체부터 바뀐 끼니로 고릅니다. 간식으로는 바꿀 수 없습니다.";
const SNACK_FOOTER =
  "간식 레시피는 끼니를 바꿀 수 없습니다. 점심·저녁에 쓰려면 새 레시피로 추가해 주세요.";

type RecipeMealGroupProps = {
  mode: "add" | "edit";
  value: MealChoice;
  /** 수정 폼에서 불러온 끼니가 간식인가 (간식 ↔ 점심·저녁 바꾸기 없음, 37.1) */
  savedSnack: boolean;
  error: string | undefined;
  disabled: boolean;
  onChange: (value: MealChoice) => void;
};

/**
 * 레시피 폼의 끼니 묶음 (design-v3 37.1). 추가 폼: 점심·저녁 / 점심만 / 저녁만 / 간식.
 * 수정 폼: 점심·저녁 레시피는 셋 중 하나, 간식 레시피는 글자 칸 `간식` 하나(누를 수 없음).
 */
export function RecipeMealGroup({
  mode,
  value,
  savedSnack,
  error,
  disabled,
  onChange,
}: RecipeMealGroupProps) {
  const colors = useColors();
  if (mode === "edit" && savedSnack) {
    return (
      <FormGroup header="끼니" footer={SNACK_FOOTER}>
        <View style={styles.staticRow}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.body, { color: colors.ink }]}
          >
            {MEAL_CHOICE_LABELS.snack}
          </Text>
        </View>
      </FormGroup>
    );
  }
  const order = mode === "add" ? ADD_ORDER : EDIT_ORDER;
  return (
    <FormGroup header="끼니" footer={mode === "add" ? ADD_FOOTER : EDIT_FOOTER}>
      <ChoiceList
        testID="recipe-meals"
        options={order.map((choice) => ({
          label: MEAL_CHOICE_LABELS[choice],
          value: choice,
        }))}
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
      {error !== undefined && <FormFieldError message={error} />}
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  staticRow: {
    minHeight: size.row,
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  body: { ...font.body },
});
