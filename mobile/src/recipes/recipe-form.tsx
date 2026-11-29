import type { ReactNode } from "react";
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
import { NumberInputRow } from "../ui/number-input-row";
import { SegmentedChoice } from "../ui/segmented-choice";
import { SelectRow } from "../ui/select-row";
import { SfSymbol } from "../ui/sf-symbol";
import { TextInputRow } from "../ui/text-input-row";
import { IngredientLineGroup } from "./ingredient-line-group";
import type { LineDraft, RecipeDraft } from "./recipe-draft";
import type { RecipeFormErrors } from "./recipe-errors";
import {
  LIST_SLOT_ORDER,
  MAIN_PROTEIN_LABELS,
  SLOT_LABELS,
} from "./recipe-format";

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
  /** 수정 폼의 맨 아래 "식단에 쓰기" 묶음 (4.7) */
  activeGroup: ReactNode;
  notice: ReactNode;
};

/**
 * 레시피 추가·수정 폼의 내용 (docs/design-v2.md 4.4): 알림 줄 → 슬롯 → 레시피 → 재료 묶음들 → 재료 추가 → (수정) 식단에 쓰기.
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
              onChange={(slot) => set({ slot: slot as Slot })}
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
          <NumberInputRow
            label="칼로리"
            value={draft.kcal}
            onChangeText={(kcal) => set({ kcal })}
            unit="kcal"
            editable={!disabled}
            invalid={errors.fields.kcal !== undefined}
          />
          {errors.fields.kcal !== undefined && (
            <FormFieldError message={errors.fields.kcal} />
          )}
          <NumberInputRow
            label="단백질"
            value={draft.proteinG}
            onChangeText={(proteinG) => set({ proteinG })}
            unit="g"
            editable={!disabled}
            invalid={errors.fields.proteinG !== undefined}
          />
          {errors.fields.proteinG !== undefined && (
            <FormFieldError message={errors.fields.proteinG} />
          )}
        </FormGroup>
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
        <FormGroup footer="김치·양파·마늘·김·숙주를 뺀 채소는 싫어하는 재료입니다. 넣어도 저장은 됩니다.">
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
            <SfSymbol
              name="plus"
              size={font.body.fontSize}
              color={colors.accent}
            />
            <Text style={[styles.body, { color: colors.accent }]}>
              재료 추가
            </Text>
          </Pressable>
          {errors.fields.ingredients !== undefined && (
            <FormFieldError message={errors.fields.ingredients} />
          )}
        </FormGroup>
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
