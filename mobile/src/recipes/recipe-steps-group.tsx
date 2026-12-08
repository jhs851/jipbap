import { useId } from "react";
import { StyleSheet, Text } from "react-native";
import { RECIPE_STEPS_MAX_LENGTH } from "../../../domain/recipe-input.ts";
import { formatNumber } from "../plan/plan-format";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormFieldError } from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { OutlinePill } from "../ui/outline-pill";
import { TextInputRow } from "../ui/text-input-row";

const PLACEHOLDER =
  "예: 1. 목살에 소금·후추를 뿌린다. 2. 팬에 앞뒤로 4분씩 굽는다.";
const FOOTER =
  '식단 짜기에는 쓰지 않습니다. 말로 시키기에서 "만드는 법"을 물으면 이 글을 보여 줍니다.';
/** 한도의 90%를 넘으면 글자 수를 보인다 (22.2) */
const COUNT_FROM = RECIPE_STEPS_MAX_LENGTH * 0.9;

type RecipeStepsGroupProps = {
  value: string;
  onChange: (steps: string) => void;
  error: string | undefined;
  disabled: boolean;
  /** AI 초안이 채운 글 그대로면 머리말 뒤 AI 초안 알약 (글을 고치면 사라진다) */
  aiDraft: boolean;
};

/**
 * 레시피 폼의 만드는 법 (docs/design-v2.md 22.2): 머리말 "만드는 법"(+ AI 초안 알약), 여러 줄 칸 하나(최소 5줄,
 * 줄 바꿈 키는 줄을 바꾸고 키보드 위 완료 막대로 닫는다), 한도의 90%를 넘으면 칸 아래 글자 수, 거절 문구, 꼬리말.
 * 비울 수 있다. 글자 수는 서버와 같이 앞뒤 공백을 뗀 글자(이모지 하나가 1자)로 센다.
 */
export function RecipeStepsGroup({
  value,
  onChange,
  error,
  disabled,
  aiDraft,
}: RecipeStepsGroupProps) {
  const colors = useColors();
  const doneBarId = `steps-done-${useId()}`;
  const length = [...value.trim()].length;
  return (
    <FormGroup
      header="만드는 법"
      headerAccessory={aiDraft ? <OutlinePill label="AI 초안" /> : undefined}
      footer={FOOTER}
    >
      <TextInputRow
        accessibilityLabel={aiDraft ? "만드는 법, AI 초안" : "만드는 법"}
        placeholder={PLACEHOLDER}
        value={value}
        onChangeText={onChange}
        editable={!disabled}
        invalid={error !== undefined}
        lineBreaksDoneBarId={doneBarId}
        minLines={5}
        testID="recipe-steps"
      />
      {length > COUNT_FROM && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.count, { color: colors.inkMuted }]}
        >
          {`${formatNumber(length)} / ${formatNumber(RECIPE_STEPS_MAX_LENGTH)}자`}
        </Text>
      )}
      {error !== undefined && <FormFieldError message={error} />}
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  count: {
    ...font.footnote,
    fontVariant: ["tabular-nums"],
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
});
