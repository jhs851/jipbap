import type { ComponentProps, ReactNode } from "react";
import {
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  MAIN_PROTEINS,
  type MainProtein,
  type Slot,
} from "../../../domain/recipe.ts";
import type { RecipeFormIngredient } from "../../../domain/recipe-pool-view.ts";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormFieldError } from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { SegmentedChoice } from "../ui/segmented-choice";
import { SelectRow } from "../ui/select-row";
import { SfSymbol } from "../ui/sf-symbol";
import { TextInputRow } from "../ui/text-input-row";
import { IngredientLineGroup } from "./ingredient-line-group";
import type { LineDraft, RecipeDraft } from "./recipe-draft";
import { AI_ESTIMATE_PILL } from "./recipe-draft-messages";
import type { RecipeFormErrors } from "./recipe-errors";
import {
  LIST_SLOT_ORDER,
  MAIN_PROTEIN_LABELS,
  SLOT_LABELS,
} from "./recipe-format";
import {
  type AiNutritionPills,
  RecipeNutritionGroup,
} from "./recipe-nutrition-group";
import { RecipeStepsGroup } from "./recipe-steps-group";
import type { TargetRangeWarnings } from "./use-target-range-warnings";

type RecipeFormProps = {
  mode: "add" | "edit";
  draft: RecipeDraft;
  ingredients: readonly RecipeFormIngredient[];
  errors: RecipeFormErrors;
  disabled: boolean;
  onChange: (next: RecipeDraft) => void;
  onAddLine: () => void;
  /** 덩어리마다 위치(내용 맨 위에서 잰 y)를 알린다. 오류 칸·새 재료 묶음으로 스크롤하는 데 쓴다 */
  onSectionLayout: (key: string, y: number) => void;
  /** 재료로 계산 단추와 결과 줄 (15.2, 15.3) */
  calc: ComponentProps<typeof RecipeNutritionGroup>["calc"];
  /** 설정의 싫어하는 재료 문장 (재료 추가 칸 꼬리말, 13.8). 읽지 못했거나 비었으면 꼬리말 없음 */
  dislikedIngredients: string | null;
  /** 탄수화물·지방 추정 표시를 보일지 (수정 폼, 불러온 값 그대로일 때만. 13.4) */
  carbFatEstimated: boolean;
  /** 말로 시키기 초안의 AI 추정 알약 (주 단백질, 영양 네 칸, 19.3). 값을 바꾸면 그 칸의 알약이 사라진다 */
  aiEstimated: {
    mainProtein: boolean;
    nutrition: AiNutritionPills;
    /** 만드는 법의 AI 초안 알약 (22.2) */
    steps: boolean;
  };
  /** 칼로리·단백질의 목표 범위 경고 (22.4). 슬롯을 바꾸면 다시 검사한다 */
  rangeWarnings: TargetRangeWarnings;
  /** 수정 폼의 맨 아래 "식단에 쓰기" 묶음 (4.7) */
  activeGroup: ReactNode;
  notice: ReactNode;
};

/**
 * 레시피 추가·수정 폼의 내용 (docs/design-v2.md 4.4, 15.1, 22.2): 알림 줄 → 슬롯 → 레시피(이름·주 단백질) → 영양 →
 * 재료 묶음들 → 재료 추가 → 만드는 법 → (수정) 식단에 쓰기.
 */
export function RecipeForm({
  mode,
  draft,
  ingredients,
  errors,
  disabled,
  onChange,
  onAddLine,
  onSectionLayout,
  carbFatEstimated,
  dislikedIngredients,
  calc,
  aiEstimated,
  rangeWarnings,
  activeGroup,
  notice,
}: RecipeFormProps) {
  const colors = useColors();
  const set = (patch: Partial<RecipeDraft>) => onChange({ ...draft, ...patch });
  const setLine = (key: string, patch: Partial<LineDraft>) =>
    set({
      lines: draft.lines.map((line) =>
        line.key === key ? { ...line, ...patch } : line,
      ),
    });
  const layout = (key: string) => (event: LayoutChangeEvent) =>
    onSectionLayout(key, event.nativeEvent.layout.y);

  return (
    <View style={styles.form}>
      {notice}
      <View onLayout={layout("slot")}>
        {mode === "add" ? (
          <FormGroup header="슬롯">
            <SegmentedChoice
              label="슬롯"
              options={LIST_SLOT_ORDER.map((slot) => ({
                label: SLOT_LABELS[slot],
                value: slot,
              }))}
              value={draft.slot === "" ? null : draft.slot}
              onChange={(slot) => {
                set({ slot: slot as Slot });
                rangeWarnings.checkAll();
              }}
              disabled={disabled}
            />
            {errors.fields.slot !== undefined && (
              <FormFieldError message={errors.fields.slot} />
            )}
          </FormGroup>
        ) : (
          <FormGroup
            header="슬롯"
            footer="슬롯은 바꿀 수 없습니다. 다른 끼니에 쓰려면 새 레시피로 추가해 주세요."
          >
            <View style={styles.staticRow}>
              <Text style={[styles.body, { color: colors.ink }]}>
                {draft.slot === "" ? "" : SLOT_LABELS[draft.slot]}
              </Text>
            </View>
          </FormGroup>
        )}
      </View>

      <View onLayout={layout("recipe")}>
        <FormGroup header="레시피">
          <TextInputRow
            accessibilityLabel="이름"
            testID="recipe-name"
            placeholder="예: 닭가슴살 스테이크 + 밥"
            value={draft.name}
            onChangeText={(name) => set({ name })}
            maxLength={40}
            editable={!disabled}
            invalid={errors.fields.name !== undefined}
          />
          {errors.fields.name !== undefined && (
            <FormFieldError message={errors.fields.name} />
          )}
          {draft.slot === "snack" ? (
            <Text style={[styles.note, { color: colors.inkMuted }]}>
              간식은 주 단백질을 정하지 않습니다.
            </Text>
          ) : (
            <SelectRow
              label="주 단백질"
              valueLabel={
                draft.mainProtein === ""
                  ? null
                  : MAIN_PROTEIN_LABELS[draft.mainProtein]
              }
              disabled={disabled}
              invalid={errors.fields.mainProtein !== undefined}
              labelPill={aiEstimated.mainProtein ? AI_ESTIMATE_PILL : undefined}
              options={MAIN_PROTEINS.map((protein) => ({
                label: MAIN_PROTEIN_LABELS[protein],
                value: protein,
              }))}
              onSelect={(protein) =>
                set({ mainProtein: protein as MainProtein })
              }
            />
          )}
          {errors.fields.mainProtein !== undefined && (
            <FormFieldError message={errors.fields.mainProtein} />
          )}
        </FormGroup>
      </View>

      <View onLayout={layout("nutrition")}>
        <RecipeNutritionGroup
          draft={draft}
          errors={errors.fields}
          disabled={disabled}
          estimated={carbFatEstimated}
          aiEstimated={aiEstimated.nutrition}
          rangeWarnings={rangeWarnings}
          onChange={set}
          calc={calc}
        />
      </View>

      <Text
        accessibilityRole="header"
        style={[styles.sectionHeader, { color: colors.inkMuted }]}
      >
        재료
      </Text>
      {draft.lines.map((line, index) => (
        <View key={line.key} onLayout={layout(line.key)}>
          <IngredientLineGroup
            number={index + 1}
            line={line}
            ingredients={ingredients}
            errors={errors.lines[line.key] ?? {}}
            disabled={disabled}
            onChange={(patch) => setLine(line.key, patch)}
            onRemove={() =>
              set({
                lines: draft.lines.filter((item) => item.key !== line.key),
              })
            }
          />
        </View>
      ))}

      <View onLayout={layout("ingredients")}>
        <FormGroup
          footer={
            dislikedIngredients === null || dislikedIngredients.trim() === ""
              ? undefined
              : `싫어하는 재료: ${dislikedIngredients}\n넣어도 저장은 됩니다.`
          }
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="재료 추가"
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={onAddLine}
            style={({ pressed }) => [
              styles.actionRow,
              pressed && { backgroundColor: colors.surfaceMuted },
            ]}
          >
            <SfSymbol name="plus" textStyle="body" color={colors.accent} />
            <Text style={[styles.body, { color: colors.accent }]}>
              재료 추가
            </Text>
          </Pressable>
          {errors.fields.ingredients !== undefined && (
            <FormFieldError message={errors.fields.ingredients} />
          )}
        </FormGroup>
      </View>

      <View onLayout={layout("steps")}>
        <RecipeStepsGroup
          value={draft.steps}
          onChange={(steps) => set({ steps })}
          error={errors.fields.steps}
          disabled={disabled}
          aiDraft={aiEstimated.steps}
        />
      </View>

      {activeGroup}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { paddingTop: space.xs, paddingBottom: space.lg },
  staticRow: {
    minHeight: size.row,
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  body: { ...font.body },
  note: {
    ...font.footnote,
    minHeight: size.row,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  sectionHeader: {
    ...font.footnote,
    marginTop: space.lg,
    paddingHorizontal: space.md * 2,
  },
  actionRow: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
});
