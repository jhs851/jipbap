import type { ComponentProps, ReactNode, Ref } from "react";
import {
  Alert,
  type HostInstance,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { MAIN_PROTEINS, type MainProtein } from "../../../domain/recipe.ts";
import type { RecipeFormIngredient } from "../../../domain/recipe-pool-view.ts";
import { usePhotoFillContext } from "../photo-fill/photo-fill-context";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormFieldError } from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { SelectRow } from "../ui/select-row";
import { SfSymbol } from "../ui/sf-symbol";
import { TextInputRow } from "../ui/text-input-row";
import { IngredientLineGroup } from "./ingredient-line-group";
import type { LineDraft, RecipeDraft } from "./recipe-draft";
import { AI_ESTIMATE_PILL } from "./recipe-draft-messages";
import type { RecipeFormErrors } from "./recipe-errors";
import { MAIN_PROTEIN_LABELS } from "./recipe-format";
import { RecipeMealGroup } from "./recipe-meal-group";
import {
  type AiNutritionPills,
  RecipeNutritionGroup,
} from "./recipe-nutrition-group";
import { RecipeStepsGroup } from "./recipe-steps-group";
import { RecipeTwoMealsGroup } from "./recipe-two-meals-group";
import type { Refill } from "./use-nutrition-calc";
import type { TargetRangeWarnings } from "./use-target-range-warnings";

type RecipeFormProps = {
  mode: "add" | "edit";
  /** 수정 폼에서 불러온 레시피가 간식인가 (끼니를 바꿀 수 없다, design-v3 37.1) */
  savedSnack: boolean;
  /** 수정 폼에서 불러온 두 끼 분량 (추가 폼은 null, design-v3 38.1) */
  savedTwoMeals: boolean | null;
  /** 이 레시피의 남은 끼니 칸 수 (두 끼를 끌 때 경고창, 38.1). 모르면 0 */
  leftoverCellCount: number;
  draft: RecipeDraft;
  ingredients: readonly RecipeFormIngredient[];
  errors: RecipeFormErrors;
  /** 저장·비활성화·삭제 중: 폼 전체를 막는다 (4.6) */
  disabled: boolean;
  /**
   * 재료로 계산 중: 네 칸·재료 묶음만 막는다 (15.2). 이름 칸 등은 그대로 둔다 — 여러 줄 입력칸은 editable이 바뀌면
   * 높이가 다시 재어져 아래 영양 묶음이 위아래로 움직였다 (AX5, 계산 뒤 화면 자리 15.3)
   */
  calculating: boolean;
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
  /** 분량 빈 줄을 채워 저절로 돈 계산 (design-v3 58.7-5 4번): 결과 줄이 붙는 줄과 입력이 끝났을 때 */
  refill: Refill | null;
  /** 결과 줄이 보이게 하는 스크롤이 잴 뷰 */
  refillNoticeRef: Ref<HostInstance>;
  onAmountEnd: (lineKey: string, amount: string) => void;
  /** 분량 칸 밖에서 숟가락 단추 ((나) 1초 기다림) / 분량 칸을 누름 (기다림 버림) */
  onSpoonOutside: (lineKey: string) => void;
  onAmountPress: (lineKey: string) => void;
  /** 재료 묶음마다 (저절로 돈 계산 뒤 화면 자리의 기준 칸, 04-recipes 15.3) */
  lineRef?: (lineKey: string) => Ref<HostInstance>;
};

/**
 * 레시피 추가·수정 폼의 내용 (docs/design-v2.md 4.4, 15.1, 22.2, design-v3 37.1): 알림 줄 → 끼니 → 레시피(이름·주 단백질) → 영양 →
 * 재료 묶음들 → 재료 추가 → 만드는 법 → (수정) 식단에 쓰기.
 */
export function RecipeForm({
  mode,
  savedSnack,
  savedTwoMeals,
  leftoverCellCount,
  draft,
  ingredients,
  errors,
  disabled,
  calculating,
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
  refill,
  refillNoticeRef,
  onAmountEnd,
  onSpoonOutside,
  onAmountPress,
  lineRef,
}: RecipeFormProps) {
  const colors = useColors();
  // 사진을 읽는 동안 그 재료 묶음의 칸들을 막는다 (design-v3 60.3). 칸 자체는 그만두기로 남는다
  const photoLine = usePhotoFillContext()?.reading?.lineKey ?? null;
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
      <View onLayout={layout("meal")}>
        <RecipeMealGroup
          mode={mode}
          value={draft.meal}
          savedSnack={savedSnack}
          error={errors.fields.meals}
          disabled={disabled}
          onChange={(meal) => {
            set({ meal });
            // 끼니를 바꾸면 목표 범위를 다시 검사한다 (37.2)
            rangeWarnings.checkAll();
          }}
        />
      </View>

      {draft.meal !== "snack" && (
        <RecipeTwoMealsGroup
          value={draft.twoMeals}
          saved={savedTwoMeals}
          disabled={disabled}
          onChange={(twoMeals) => {
            const apply = () => {
              set({ twoMeals });
              // 한 끼 몫으로 목표 범위를 다시 검사한다 (38.1 4번)
              rangeWarnings.checkAll();
            };
            // 남은 끼니 칸이 있는 레시피에서 끄면 묻는다 (38.1)
            if (!twoMeals && savedTwoMeals === true && leftoverCellCount > 0) {
              Alert.alert(
                "두 끼 분량을 끌까요?",
                `이 레시피의 남은 끼니가 식단 ${leftoverCellCount}칸에 들어 있습니다. 끄고 저장하면 그 칸은 보통 끼니가 되고 재료가 장보기에 더해집니다.`,
                [
                  { text: "취소", style: "cancel" },
                  { text: "끄기", onPress: apply },
                ],
              );
              return;
            }
            apply();
          }}
        />
      )}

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
          {draft.meal === "snack" ? (
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.note, { color: colors.inkMuted }]}
            >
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
          disabled={disabled || calculating}
          estimated={carbFatEstimated}
          aiEstimated={aiEstimated.nutrition}
          rangeWarnings={rangeWarnings}
          onChange={set}
          calc={calc}
        />
      </View>

      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityRole="header"
        style={[styles.sectionHeader, { color: colors.inkMuted }]}
      >
        {draft.twoMeals && draft.meal !== "snack" ? "재료 (두 끼 몫)" : "재료"}
      </Text>
      {draft.lines.map((line, index) => (
        <View
          key={line.key}
          ref={lineRef?.(line.key)}
          onLayout={layout(line.key)}
        >
          <IngredientLineGroup
            number={index + 1}
            line={line}
            ingredients={ingredients}
            errors={errors.lines[line.key] ?? {}}
            disabled={disabled || calculating || photoLine === line.key}
            onChange={(patch) => setLine(line.key, patch)}
            onRemove={() =>
              set({
                lines: draft.lines.filter((item) => item.key !== line.key),
              })
            }
            refill={refill?.lineKey === line.key ? refill : null}
            refillNoticeRef={refillNoticeRef}
            onAmountEnd={(amount) => onAmountEnd(line.key, amount)}
            onSpoonOutside={() => onSpoonOutside(line.key)}
            onAmountPress={() => onAmountPress(line.key)}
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
            accessibilityState={{ disabled: disabled || calculating }}
            disabled={disabled || calculating}
            onPress={onAddLine}
            style={({ pressed }) => [
              styles.actionRow,
              pressed && { backgroundColor: colors.surfaceMuted },
            ]}
          >
            <SfSymbol name="plus" textStyle="body" color={colors.accent} />
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.body, { color: colors.accent }]}
            >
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
