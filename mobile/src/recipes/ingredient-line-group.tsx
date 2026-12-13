import { type Ref, useRef, useState } from "react";
import {
  type HostInstance,
  Pressable,
  StyleSheet,
  Text,
  type TextInputInstance,
  View,
} from "react-native";
import {
  INGREDIENT_CATEGORIES,
  INGREDIENT_UNITS,
  type IngredientCategory,
  NO_AMOUNT_UNIT,
} from "../../../domain/ingredient.ts";
import type { RecipeFormIngredient } from "../../../domain/recipe-pool-view.ts";
import { useAiState } from "../ai/use-ai-state";
import { PhotoFillCell } from "../photo-fill/photo-fill-cell";
import { usePhotoFillContext } from "../photo-fill/photo-fill-context";
import { PhotoFillNotices } from "../photo-fill/photo-fill-notices";
import { photoNotices } from "../photo-fill/photo-fill-state";
import { formatNumber } from "../plan/plan-format";
import { CATEGORY_LABELS } from "../shopping/shopping-format";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormFieldError } from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";
import { NumberInputRow } from "../ui/number-input-row";
import { SelectRow } from "../ui/select-row";
import { SfSymbol } from "../ui/sf-symbol";
import { TextButton } from "../ui/text-button";
import { TextInputRow } from "../ui/text-input-row";
import { BLANK_PLACEHOLDER, previousAmountLine } from "./blank-amount-messages";
import { IngredientNutritionView } from "./ingredient-nutrition-view";
import { newIngredientNutritionRows } from "./new-ingredient-nutrition-rows";
import {
  chosenIngredient,
  type LineDraft,
  NEW_INGREDIENT,
} from "./recipe-draft";
import { unitMismatchHint } from "./recipe-draft-messages";
import type { LineMessages } from "./recipe-errors";
import { RefillNotices } from "./refill-notices";
import { AMOUNT_MAX, addSpoon } from "./spoon-amount";
import { SpoonHelpRow } from "./spoon-help-row";
import type { Refill } from "./use-nutrition-calc";

const NO_AMOUNT_LABEL = "분량 없음";
const UNIT_HELP =
  "액체(간장·식초·기름·물엿)는 ml, 가루·장(설탕·소금·고춧가루·고추장)은 g로 넣어 주세요.";
const SPOON_NOT_NUMBER = "숫자로 입력해 주세요.";
const SPOON_OVER_MAX = `분량은 ${formatNumber(AMOUNT_MAX)} ml까지 넣을 수 있습니다.`;
const NO_AMOUNT_HELP =
  "분량 없는 재료는 상시 재고로 만들어집니다. 장보기에는 '재고 확인'으로 나오고, 영양 계산에는 들어가지 않습니다.";

type IngredientLineGroupProps = {
  /** 1부터 센 번호 (머리말 "재료 {n}") */
  number: number;
  line: LineDraft;
  ingredients: readonly RecipeFormIngredient[];
  errors: LineMessages;
  disabled: boolean;
  onChange: (patch: Partial<LineDraft>) => void;
  onRemove: () => void;
  /** 이 줄의 분량을 채워 저절로 돈 계산 (design-v3 58.7-5 4번). 이 줄의 것이 아니면 null */
  refill: Refill | null;
  /** 결과 줄이 보이게 하는 스크롤이 잴 뷰 (58.7-5 4번) */
  refillNoticeRef: Ref<HostInstance>;
  /** 분량 칸에서 나옴 ((가) 입력이 끝남). 방금 값을 준다 */
  onAmountEnd: (amount: string) => void;
  /** 분량 칸에 커서가 없을 때 숟가락 단추를 누름 ((나) 1초 기다림) */
  onSpoonOutside: () => void;
  /** 분량 칸을 누르는 순간 ((나)의 기다림을 버리고 (가)로) */
  onAmountPress: () => void;
};

/**
 * 재료 묶음 하나 (docs/design-v2.md 4.4의 4).
 * 기존 재료: 재료 → 분량(또는 분량 없음 · 상시 재고) → 영양(보기 전용, 15.5) → 쿠팡 검색어(고치기) → 재료 빼기.
 * 새 재료: 재료(새 재료) → 새 재료 이름 → 카테고리 → 단위 → 쿠팡 검색어 → 분량 → 영양 기준·네 칸·출처·안내(15.6) → 재료 빼기.
 */
export function IngredientLineGroup({
  number,
  line,
  ingredients,
  errors,
  disabled,
  onChange,
  onRemove,
  refill,
  refillNoticeRef,
  onAmountEnd,
  onSpoonOutside,
  onAmountPress,
}: IngredientLineGroupProps) {
  const colors = useColors();
  const photo = usePhotoFillContext();
  const aiState = useAiState();
  const amountInput = useRef<TextInputInstance>(null);
  // 숟가락 도움 단추가 막은 이유 (41.2). 다음 동작(분량 고치기, 다른 단추)에서 다시 판단한다
  const [spoonError, setSpoonError] = useState<string | null>(null);
  const prefix = `재료 ${number}`;
  const isNew = line.choice === NEW_INGREDIENT;
  const chosen = chosenIngredient(line, ingredients);
  const choiceLabel = isNew ? "새 재료" : (chosen?.name ?? null);
  // 새 재료의 단위 "분량 없음" (design-v3 40.3): 분량 칸은 보기 전용, 영양 칸 없음
  const newNoAmount = isNew && line.unit === NO_AMOUNT_UNIT;
  const unit = isNew
    ? line.unit === "" || line.unit === NO_AMOUNT_UNIT
      ? null
      : line.unit
    : (chosen?.unit ?? null);

  const choiceRow = (
    <SelectRow
      key="ingredient"
      label="재료"
      accessibilityLabel={`${prefix} 재료`}
      valueLabel={choiceLabel}
      disabled={disabled}
      invalid={errors.ingredient !== undefined}
      options={[
        { label: "새 재료 만들기", value: NEW_INGREDIENT, icon: "plus" },
        ...ingredients.map((item) => ({
          label: item.name,
          value: String(item.id),
        })),
      ]}
      onSelect={(choice) =>
        onChange({ choice, isEditingQuery: false, coupangQuery: "" })
      }
    />
  );

  const amountRow =
    chosen?.noAmount === true || newNoAmount ? (
      <View key="amount" style={styles.staticRow}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.label, { color: colors.ink }]}
        >
          분량
        </Text>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.staticValue, { color: colors.inkMuted }]}
        >
          {/* 상시 재고에서 뺀 사용자가 만든 분량 없는 재료는 "분량 없음"만 (api-v3 6.4 isStaple, design-v3 40.3) */}
          {chosen?.isStaple === false && !newNoAmount
            ? "분량 없음"
            : "분량 없음 · 상시 재고"}
        </Text>
      </View>
    ) : (
      <NumberInputRow
        key="amount"
        label="분량"
        accessibilityLabel={`${prefix} 분량`}
        value={line.amount}
        onChangeText={(amount) => {
          setSpoonError(null);
          onChange({ amount });
        }}
        onBlur={() => onAmountEnd(line.amount)}
        onPressIn={onAmountPress}
        inputRef={amountInput}
        // 단위를 바꿔 빈 줄 (58.7-5 1번): 입력 오류 모양이 아니라 안내 글자. 초안의 빈 줄은 칸 표시가 대신한다 (19.3 4')
        placeholder={
          line.blankAtOpen && !line.unitMismatch && !line.draftBlank
            ? BLANK_PLACEHOLDER
            : undefined
        }
        unit={unit}
        decimal
        editable={!disabled}
        invalid={errors.amount !== undefined}
      />
    );

  // ml 줄에만 숟가락 도움 (41.2). 분량 없음·다른 단위 줄에는 없다
  const spoonRows =
    unit === "ml" && !newNoAmount && chosen?.noAmount !== true
      ? [
          <SpoonHelpRow
            key="spoon"
            prefix={prefix}
            amount={line.amount}
            disabled={disabled}
            onAdd={(ml) => {
              const result = addSpoon(line.amount, ml);
              if (!result.ok) {
                setSpoonError(
                  result.reason === "not_number"
                    ? SPOON_NOT_NUMBER
                    : SPOON_OVER_MAX,
                );
                return;
              }
              setSpoonError(null);
              onChange({ amount: result.amount });
              // 칸이 열려 있으면 칸에서 나올 때 한 번 ((가)), 칸 밖에서 누르면 마지막 누름 뒤 1초에 한 번 ((나), 58.7-5 4번)
              if (amountInput.current?.isFocused() !== true) {
                onSpoonOutside();
              }
            }}
          />,
          errorRow("spoon", spoonError ?? undefined),
        ]
      : [];

  // 초안에서 분량이 빈 줄의 칸 표시 (19.3 4', design-v3 58.7-7 4번): 값을 넣으면 사라진다
  const hintUnit = isNew ? unit : (chosen?.unit ?? null);
  const blankHintRow =
    (line.unitMismatch || line.draftBlank) &&
    line.amount.trim() === "" &&
    hintUnit !== null ? (
      <View key="blankHint" style={styles.hint}>
        <NoticeLine kind="notice" text={unitMismatchHint(hintUnit)} />
      </View>
    ) : null;
  // 다시 계산 결과 줄: 분량 칸 바로 아래, 칸 표시보다 아래 (58.7-5 4번, 58.7-7 4번)
  const refillRow =
    refill === null || refill.result.kind === "pending" ? null : (
      <RefillNotices
        key="refill"
        result={refill.result}
        ingredientName={refill.name}
        viewRef={refillNoticeRef}
      />
    );

  // 사진으로 채우기 (design-v3 60.1): 새 재료이고 분량 있는 단위일 때, 사진 모듈이 든 빌드에서만
  const notices =
    photo === null ? [] : photoNotices(photo.stateOf(line.key), line);
  const photoRows =
    photo === null || !isNew || newNoAmount
      ? []
      : [
          <PhotoFillCell
            key="photoFill"
            needsUnit={line.unit === ""}
            aiDisabled={aiState === "disabled"}
            reading={photo.reading?.lineKey === line.key ? photo.reading : null}
            blocked={disabled || photo.reading !== null}
            onPress={() => photo.press(line)}
            onStop={photo.stop}
          />,
          notices.length === 0 ? null : (
            <PhotoFillNotices
              key="photoNotices"
              notices={notices}
              onUndo={() => photo.undo(line.key)}
              onOpenSettings={photo.openSettings}
            />
          ),
        ];

  const removeLabel =
    chosen !== undefined ? `${chosen.name} 빼기` : `${prefix} 빼기`;
  const removeRow = (
    <Pressable
      key="remove"
      accessibilityRole="button"
      accessibilityLabel={removeLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onRemove}
      style={({ pressed }) => [
        styles.actionRow,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <SfSymbol
        name="minus.circle.fill"
        textStyle="body"
        color={colors.danger}
      />
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.actionText, { color: colors.danger }]}
      >
        재료 빼기
      </Text>
    </Pressable>
  );

  const rows = isNew
    ? [
        choiceRow,
        errorRow("ingredient", errors.ingredient),
        <TextInputRow
          key="newName"
          accessibilityLabel={`${prefix} 새 재료 이름`}
          placeholder="새 재료 이름"
          value={line.newName}
          onChangeText={(newName) => onChange({ newName })}
          editable={!disabled}
          invalid={errors.newName !== undefined}
        />,
        errorRow("newName", errors.newName),
        <SelectRow
          key="category"
          label="카테고리"
          accessibilityLabel={`${prefix} 카테고리`}
          valueLabel={
            line.category === "" ? null : CATEGORY_LABELS[line.category]
          }
          disabled={disabled}
          invalid={errors.category !== undefined}
          options={INGREDIENT_CATEGORIES.map((category) => ({
            label: CATEGORY_LABELS[category],
            value: category,
          }))}
          onSelect={(category) =>
            onChange({ category: category as IngredientCategory })
          }
        />,
        errorRow("category", errors.category),
        <SelectRow
          key="unit"
          label="단위"
          accessibilityLabel={`${prefix} 단위`}
          valueLabel={
            line.unit === ""
              ? null
              : line.unit === NO_AMOUNT_UNIT
                ? NO_AMOUNT_LABEL
                : line.unit
          }
          disabled={disabled}
          invalid={errors.unit !== undefined}
          options={[
            ...INGREDIENT_UNITS.map((item) => ({ label: item, value: item })),
            { label: NO_AMOUNT_LABEL, value: NO_AMOUNT_UNIT },
          ]}
          onSelect={(picked) => onChange({ unit: picked as LineDraft["unit"] })}
        />,
        errorRow("unit", errors.unit),
        <Text
          lineBreakStrategyIOS="hangul-word"
          key="unitHelp"
          style={[styles.help, { color: colors.inkMuted }]}
        >
          {UNIT_HELP}
        </Text>,
        newNoAmount ? (
          <Text
            lineBreakStrategyIOS="hangul-word"
            key="noAmountHelp"
            style={[styles.help, { color: colors.inkMuted }]}
          >
            {NO_AMOUNT_HELP}
          </Text>
        ) : null,
        <TextInputRow
          key="coupangQuery"
          accessibilityLabel={`${prefix} 쿠팡 검색어`}
          placeholder="비우면 재료 이름으로 검색"
          value={line.coupangQuery}
          onChangeText={(coupangQuery) => onChange({ coupangQuery })}
          editable={!disabled}
        />,
        amountRow,
        errorRow("amount", errors.amount),
        blankHintRow,
        refillRow,
        ...spoonRows,
        ...(newNoAmount
          ? []
          : newIngredientNutritionRows({
              prefix,
              line,
              errors,
              disabled,
              colors,
              onChange,
              photoRows,
            })),
        removeRow,
      ]
    : [
        choiceRow,
        errorRow("ingredient", errors.ingredient),
        amountRow,
        errorRow("amount", errors.amount),
        blankHintRow,
        refillRow,
        // 단위를 바꾸기 전 분량 (58.7-5 2번): 분량 칸 아래(결과 줄이 있으면 그 아래), 숟가락 도움보다 위
        line.previousAmount === undefined ? null : (
          <Text
            lineBreakStrategyIOS="hangul-word"
            key="previousAmount"
            style={[styles.help, { color: colors.inkMuted }]}
          >
            {previousAmountLine(line.previousAmount)}
          </Text>
        ),
        ...spoonRows,
        // 단위가 없는 재료(분량 없음)에는 영양 칸이 없다 (15.5)
        chosen === undefined || chosen.noAmount ? null : (
          <IngredientNutritionView
            key="nutrition"
            prefix={prefix}
            ingredient={chosen}
          />
        ),
        ...(chosen === undefined
          ? []
          : line.isEditingQuery
            ? [
                <TextInputRow
                  key="coupangQuery"
                  accessibilityLabel={`${prefix} 쿠팡 검색어`}
                  placeholder="쿠팡 검색어"
                  value={line.coupangQuery}
                  onChangeText={(coupangQuery) => onChange({ coupangQuery })}
                  editable={!disabled}
                  autoFocus
                />,
                <Text
                  lineBreakStrategyIOS="hangul-word"
                  key="queryHelp"
                  style={[styles.help, { color: colors.inkMuted }]}
                >
                  이 재료를 쓰는 모든 레시피의 장보기 링크에 적용됩니다. 비우면
                  재료 이름으로 검색합니다.
                </Text>,
              ]
            : [
                <View key="coupangQuery" style={styles.staticRow}>
                  <Text
                    lineBreakStrategyIOS="hangul-word"
                    style={[styles.label, { color: colors.ink }]}
                  >
                    쿠팡 검색어
                  </Text>
                  <Text
                    lineBreakStrategyIOS="hangul-word"
                    style={[styles.staticValue, { color: colors.inkMuted }]}
                  >
                    {chosen.coupangQuery}
                  </Text>
                  <TextButton
                    label="고치기"
                    textStyle="subheadline"
                    onPress={() =>
                      onChange({
                        isEditingQuery: true,
                        coupangQuery: chosen.coupangQuery,
                      })
                    }
                  />
                </View>,
              ]),
        removeRow,
      ];

  return (
    <FormGroup header={prefix} testID={`ingredient-line-${line.key}`}>
      {rows.filter((row) => row !== null)}
    </FormGroup>
  );
}

function errorRow(key: string, message: string | undefined) {
  return message === undefined ? null : (
    <FormFieldError key={`${key}-error`} message={message} />
  );
}

const styles = StyleSheet.create({
  // 칸 아래 표시 (1.7의 입력 칸 아래 문구와 같은 자리): 좌우 16, 위아래 8
  hint: { paddingHorizontal: space.md, paddingVertical: space.xs },
  staticRow: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  label: { ...font.body },
  staticValue: { ...font.body, flex: 1, textAlign: "right" },
  actionRow: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  actionText: { ...font.body },
  help: {
    ...font.footnote,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
});
