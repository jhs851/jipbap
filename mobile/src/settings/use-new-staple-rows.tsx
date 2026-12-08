import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  INGREDIENT_CATEGORIES,
  type IngredientCategory,
} from "../../../domain/ingredient.ts";
import type { StapleSettingsView } from "../../../domain/staple-settings.ts";
import { SAVE_FAILED } from "../plan/plan-messages";
import { INGREDIENTS_QUERY_KEY } from "../recipes/recipe-requests";
import { CATEGORY_LABELS } from "../shopping/shopping-format";
import { font, haptic, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormFieldError } from "../ui/form-field-error";
import { NoticeLine } from "../ui/notice-line";
import { SelectRow } from "../ui/select-row";
import { SfSymbol } from "../ui/sf-symbol";
import { TextButton } from "../ui/text-button";
import { TextInputRow } from "../ui/text-input-row";
import {
  CATEGORY_REQUIRED,
  NEW_STAPLE_GUIDE,
  NEW_STAPLE_NAME_MAX,
  type NewStapleErrors,
  nameErrorText,
  nameTakenMessage,
} from "./new-staple-messages";
import { createStapleIngredient, STAPLES_QUERY_KEY } from "./settings-requests";
import { STAPLE_WRITE_KEY } from "./staple-write-key";

type NewStapleInput = { name: string; category: IngredientCategory };

/**
 * 상시 재고 묶음 끝의 새 재료 만들기 (design-v3 40.1). 묶음 안 칸들을 돌려준다 (묶음이 칸 사이 구분선을 긋는다).
 * 닫힘: `plus` + 새 재료 만들기. 열림: 이름 → 카테고리 → 안내 → 취소·만들기 (→ 실패 줄).
 * 다른 탭에 다녀와도 열린 채 넣던 값 그대로다 (설정 화면이 남아 있으므로). busy면 묶음의 다른 쓰기가 진행 중이다.
 */
export function useNewStapleRows(
  view: StapleSettingsView,
  busy: boolean,
): ReactNode[] {
  const colors = useColors();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<IngredientCategory | "">("");
  const [errors, setErrors] = useState<NewStapleErrors>({});

  function reset() {
    setOpen(false);
    setName("");
    setCategory("");
    setErrors({});
  }

  const create = useMutation({
    mutationKey: STAPLE_WRITE_KEY,
    mutationFn: (input: NewStapleInput) =>
      createStapleIngredient(input.name, input.category),
    onMutate: () => setErrors({}),
    onSuccess: async (outcome, input) => {
      if (outcome.kind === "success") {
        // 새 품목 칸이 목록에 보일 때 처리 중이 끝난다. 레시피 폼의 재료 목록·장보기의 재고 확인도 바뀐다
        await queryClient.invalidateQueries({ queryKey: STAPLES_QUERY_KEY });
        queryClient.invalidateQueries({ queryKey: INGREDIENTS_QUERY_KEY });
        queryClient.invalidateQueries({ queryKey: ["shopping-list"] });
        haptic.light();
        reset();
        return;
      }
      haptic.error();
      if (outcome.kind === "unexpected") {
        setErrors({ submit: SAVE_FAILED });
        return;
      }
      if (outcome.body.reason === "name_taken") {
        setErrors({ name: nameTakenMessage(input.name, view) });
        return;
      }
      const next: NewStapleErrors = {};
      for (const error of outcome.body.errors) {
        if (error.field === "name") next.name = nameErrorText(error.code);
        else next.category = CATEGORY_REQUIRED;
      }
      setErrors(next);
    },
  });
  const creating = create.isPending;
  const locked = busy || creating;

  if (!open) {
    return [
      <Pressable
        key="new-staple"
        accessibilityRole="button"
        accessibilityLabel="새 재료 만들기"
        accessibilityHint="두 번 탭하면 이름과 카테고리를 넣는 칸이 열립니다"
        accessibilityState={{ disabled: locked }}
        disabled={locked}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.actionRow,
          pressed && { backgroundColor: colors.surfaceMuted },
        ]}
      >
        <SfSymbol
          name="plus"
          textStyle="body"
          color={locked ? colors.inkDisabled : colors.accent}
        />
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[
            styles.body,
            styles.shrink,
            { color: locked ? colors.inkDisabled : colors.accent },
          ]}
        >
          새 재료 만들기
        </Text>
      </Pressable>,
    ];
  }

  const picked = category === "" ? null : category;
  const ready = name.trim() !== "" && picked !== null;
  return [
    <TextInputRow
      key="new-staple-name"
      accessibilityLabel="새 재료 이름"
      testID="new-staple-name"
      placeholder="예: 간장"
      value={name}
      onChangeText={setName}
      maxLength={NEW_STAPLE_NAME_MAX}
      editable={!creating}
      invalid={errors.name !== undefined}
      autoFocus
    />,
    errors.name === undefined ? null : (
      <FormFieldError key="new-staple-name-error" message={errors.name} />
    ),
    <SelectRow
      key="new-staple-category"
      label="카테고리"
      accessibilityLabel="새 재료 카테고리"
      valueLabel={category === "" ? null : CATEGORY_LABELS[category]}
      disabled={creating}
      invalid={errors.category !== undefined}
      options={INGREDIENT_CATEGORIES.map((item) => ({
        label: CATEGORY_LABELS[item],
        value: item,
      }))}
      onSelect={(value) => setCategory(value as IngredientCategory)}
    />,
    errors.category === undefined ? null : (
      <FormFieldError
        key="new-staple-category-error"
        message={errors.category}
      />
    ),
    <Text
      lineBreakStrategyIOS="hangul-word"
      key="new-staple-guide"
      style={[styles.guide, { color: colors.inkMuted }]}
    >
      {NEW_STAPLE_GUIDE}
    </Text>,
    <View key="new-staple-buttons" style={styles.buttons}>
      <TextButton
        label="취소"
        textStyle="body"
        semibold={false}
        accessibilityLabel="새 재료 만들기 취소"
        disabled={creating}
        onPress={reset}
      />
      <TextButton
        label={creating ? "만드는 중…" : "만들기"}
        textStyle="body"
        widthOf="만드는 중…"
        disabled={!ready || locked}
        onPress={() => {
          if (picked === null || name.trim() === "" || locked) return;
          // 빠르게 두 번 누름도 막는다 (누를 수 없음 표시는 다음 그리기 때 반영된다)
          if (queryClient.isMutating({ mutationKey: STAPLE_WRITE_KEY }) > 0)
            return;
          create.mutate({ name, category: picked });
        }}
      />
    </View>,
    errors.submit === undefined ? null : (
      <View key="new-staple-failure" style={styles.failure}>
        <NoticeLine kind="failure" text={errors.submit} />
      </View>
    ),
  ];
}

const styles = StyleSheet.create({
  actionRow: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  body: { ...font.body },
  // 큰 글자에서 칸 밖으로 밀리지 않고 줄을 바꾼다
  shrink: { flexShrink: 1 },
  guide: {
    ...font.footnote,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  buttons: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.md,
  },
  failure: { paddingHorizontal: space.md, paddingVertical: space.xs },
});
