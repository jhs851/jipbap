import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import type { StapleSettingsView } from "../../../domain/staple-settings.ts";
import { SAVE_FAILED } from "../plan/plan-messages";
import { INGREDIENTS_QUERY_KEY } from "../recipes/recipe-requests";
import { font, haptic, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";
import { SelectRow } from "../ui/select-row";
import { SfSymbol } from "../ui/sf-symbol";
import { TextButton } from "../ui/text-button";
import {
  removeNoAmountMessage,
  removeNoAmountTitle,
} from "./new-staple-messages";
import {
  NOT_REMOVABLE,
  STAPLE_FOOTER,
  STAPLE_OTHER_REFUSAL,
} from "./settings-messages";
import { STAPLES_QUERY_KEY, setStaple } from "./settings-requests";
import { STAPLE_WRITE_KEY } from "./staple-write-key";
import { useNewStapleRows } from "./use-new-staple-rows";

type StapleGroupProps = {
  view: StapleSettingsView;
};

/** 진행 중인 일: 추가(add) 또는 해제할 품목 id */
type Busy = "add" | number | null;

type StapleWrite = { ingredientId: number; isStaple: boolean; at: Busy };

/**
 * 상시 재고 품목 (docs/design-v2.md 5.4). 추가와 해제는 바로 저장되고(진동 light), 위쪽 저장 단추와 따로다.
 * 하나가 진행되는 동안 이 묶음의 추가와 모든 해제를 누를 수 없다. 실패하면 그 자리 아래에 문구 (진동 error).
 */
export function StapleGroup({ view }: StapleGroupProps) {
  const colors = useColors();
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<number | null>(null);
  const [failure, setFailure] = useState<{ at: Busy; text: string } | null>(
    null,
  );
  // 레시피 폼의 재료 줄은 상시 재고 여부(isStaple)로 "분량 없음 · 상시 재고"와 "분량 없음"을 가른다 (api-v3 6.4)
  function invalidateFormIngredients() {
    queryClient.invalidateQueries({ queryKey: INGREDIENTS_QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: ["recipe"] });
  }
  const write = useMutation({
    mutationKey: STAPLE_WRITE_KEY,
    mutationFn: ({ ingredientId, isStaple }: StapleWrite) =>
      setStaple(ingredientId, isStaple),
    onMutate: () => setFailure(null),
    onSuccess: async (outcome, { at }) => {
      if (outcome.kind === "success") {
        // 칸이 바뀐 목록이 보일 때 처리 중이 끝난다. 장보기의 "재고 확인" 표시도 바뀐다
        await queryClient.invalidateQueries({ queryKey: STAPLES_QUERY_KEY });
        queryClient.invalidateQueries({ queryKey: ["shopping-list"] });
        invalidateFormIngredients();
        if (at === "add") setPicked(null);
        haptic.light();
        return;
      }
      setFailure({
        at,
        text:
          outcome.kind === "unexpected"
            ? SAVE_FAILED
            : outcome.body.reason === "not_removable"
              ? NOT_REMOVABLE
              : STAPLE_OTHER_REFUSAL,
      });
      if (outcome.kind === "unexpected") {
        // 서버에서는 저장됐을 수도 있어 조용히 다시 읽는다 (1.17)
        queryClient.invalidateQueries({ queryKey: STAPLES_QUERY_KEY });
        invalidateFormIngredients();
      }
      haptic.error();
    },
  });
  const busy: Busy = write.isPending ? (write.variables?.at ?? null) : null;
  // 새 재료 만들기도 같은 열쇠라 그동안 추가·해제를 막는다 (40.1)
  const groupBusy =
    useIsMutating({ mutationKey: STAPLE_WRITE_KEY }) > 0 || busy !== null;
  const newStapleRows = useNewStapleRows(view, groupBusy);
  function change(ingredientId: number, isStaple: boolean, at: Busy) {
    // 하나가 진행되는 동안 이 묶음의 다른 추가·해제는 받지 않는다 (5.4. 빠르게 두 번 누름도 여기서 막는다)
    if (queryClient.isMutating({ mutationKey: STAPLE_WRITE_KEY }) > 0) return;
    write.mutate({ ingredientId, isStaple, at });
  }

  // 사용자가 만든 분량 없는 재료는 빼기 전에 묻는다 (장보기에 처음 보는 모양으로 나오므로, 40.2)
  function confirmRemoveNoAmount(ingredientId: number, name: string) {
    Alert.alert(removeNoAmountTitle(name), removeNoAmountMessage(name), [
      { text: "취소", style: "cancel" },
      {
        text: "빼기",
        onPress: () => change(ingredientId, false, ingredientId),
      },
    ]);
  }

  const failureLine = (at: Busy) =>
    failure?.at === at ? (
      <View key={`failure-${String(at)}`} style={styles.failure}>
        <NoticeLine kind="failure" text={failure.text} />
      </View>
    ) : null;

  const pickedName =
    view.options.find((option) => option.id === picked)?.name ?? null;

  return (
    <FormGroup header="상시 재고 품목" footer={STAPLE_FOOTER}>
      {view.staples.flatMap((item) => [
        <View
          key={item.id}
          style={styles.row}
          accessible={!item.removable}
          accessibilityLabel={
            item.removable ? undefined : `${item.name}, 해제 불가`
          }
        >
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.name, { color: colors.ink }]}
          >
            {item.name}
          </Text>
          {item.removable ? (
            <TextButton
              label={busy === item.id ? "해제 중…" : "해제"}
              textStyle="body"
              semibold={false}
              widthOf="해제 중…"
              accessibilityLabel={`${item.name} 상시 재고 해제`}
              disabled={groupBusy}
              onPress={() =>
                item.noAmount === true
                  ? confirmRemoveNoAmount(item.id, item.name)
                  : change(item.id, false, item.id)
              }
            />
          ) : (
            <View style={styles.locked}>
              <SfSymbol
                name="lock.fill"
                size={size.iconSmall}
                color={colors.inkMuted}
              />
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[styles.lockedText, { color: colors.inkMuted }]}
              >
                해제 불가
              </Text>
            </View>
          )}
        </View>,
        failureLine(item.id),
      ])}
      <View key="add" style={styles.addRow}>
        <View style={styles.addSelect}>
          <SelectRow
            label="추가할 품목"
            valueLabel={pickedName}
            emptyLabel="품목 고르기"
            disabled={groupBusy}
            options={view.options.map((option) => ({
              label: option.name,
              value: String(option.id),
              // 뺀 분량 없는 재료는 메뉴 부제 "분량 없음" (40.2)
              ...(option.noAmount === true ? { subtitle: "분량 없음" } : {}),
            }))}
            onSelect={(value) => setPicked(Number(value))}
          />
        </View>
        <TextButton
          label={busy === "add" ? "추가 중…" : "추가"}
          textStyle="body"
          widthOf="추가 중…"
          disabled={picked === null || groupBusy}
          onPress={() => {
            if (picked !== null) change(picked, true, "add");
          }}
        />
      </View>
      {failureLine("add")}
      {newStapleRows}
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  name: { ...font.body, flex: 1 },
  locked: { flexDirection: "row", alignItems: "center", gap: space.xxs },
  lockedText: { ...font.footnote },
  addRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: space.md,
  },
  addSelect: { flex: 1 },
  failure: { paddingHorizontal: space.md, paddingVertical: space.xs },
});
