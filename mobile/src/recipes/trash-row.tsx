import {
  ActivityIndicator,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { RecipeTrashItem } from "../../../domain/recipe-trash.ts";
import { forReader } from "../plan/plan-format";
import { font, fontScale, fontWeight, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { formatKstDay, formatKstDayForReader } from "../time/kst-day";
import { OutlinePill } from "../ui/outline-pill";
import { SfSymbol } from "../ui/sf-symbol";
import { TextButton } from "../ui/text-button";
import { BLANK_PILL } from "./blank-amount-messages";
import { formatMeals } from "./recipe-format";
import { RecipeIcon } from "./recipe-icon";

/** 이 칸에서 처리 중인 동작 */
export type TrashRowBusy = "restore" | "purge";

const IN_USE = "식단 기록에 있어 휴지통에만 둘 수 있습니다.";

const BUSY_LABEL: Record<TrashRowBusy, string> = {
  restore: "되살리는 중…",
  purge: "삭제하는 중…",
};

type TrashRowProps = {
  recipe: RecipeTrashItem;
  /** 이 칸에서 처리 중인 동작 */
  busy: TrashRowBusy | null;
  /** 다른 칸이 처리 중이라 누를 수 없음 (한 번에 하나, 36.6) */
  disabled: boolean;
  onRestore: () => void;
  onPurge: () => void;
};

/**
 * 휴지통의 칸 (design-v3 36.4): 이름(+ 비활성 알약) → `{끼니} · {12.2(수)} 삭제` → (쓰인 적 있으면) 자물쇠 줄 →
 * 되살리기 · 완전히 삭제. 칸 전체를 누르는 곳이 아니다. 단추 둘은 한 줄에 안 들어가면 완전히 삭제가 다음 줄로 내려간다.
 * 그림(28)은 이름 첫 줄 앞에 둔다 (39.3).
 */
export function TrashRow({
  recipe,
  busy,
  disabled,
  onRestore,
  onPurge,
}: TrashRowProps) {
  const colors = useColors();
  // 큰 글자(배율 1.5 이상)면 단추 둘을 쌓는다 (36.7). 그보다 작아도 한 줄에 안 들어가면 줄을 바꾼다
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const meals = formatMeals(recipe.meals);
  const reader = [
    recipe.name,
    ...(recipe.twoMeals === true ? ["두 끼"] : []),
    ...(recipe.hasBlankAmount === true ? [BLANK_PILL] : []),
    ...(recipe.isActive ? [] : ["비활성"]),
    meals,
    `${formatKstDayForReader(recipe.hiddenAt)} 삭제`,
    ...(recipe.canPurge ? [] : [IN_USE]),
  ].join(", ");

  function busyButton(kind: TrashRowBusy) {
    return (
      <View
        style={styles.busy}
        accessible
        accessibilityLabel={BUSY_LABEL[kind]}
        accessibilityState={{ busy: true }}
      >
        <ActivityIndicator size="small" color={colors.inkMuted} />
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.button, { color: colors.inkMuted }]}
        >
          {BUSY_LABEL[kind]}
        </Text>
      </View>
    );
  }

  return (
    // 그림 28 + 12 오른쪽 한 열에 이름·끼니·자물쇠 줄·단추 줄 (design-v3 36.4: 2~4번 줄도 이름 시작점에서). 그림은 이름 첫 줄과 위를 맞춘다 (39.3)
    <View style={styles.row} testID={`trash-${recipe.id}`}>
      <RecipeIcon protein={recipe.mainProtein} size="list" />
      <View style={styles.body}>
        <View accessible accessibilityLabel={forReader(reader)}>
          <View style={styles.nameLine}>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.name, { color: colors.ink }]}
            >
              {recipe.name}
            </Text>
            {/* 두 끼 레시피면 이름 뒤 두 끼 알약 (design-v3 36.4, 38.2) */}
            {recipe.twoMeals === true && <OutlinePill label="두 끼" />}
            {recipe.hasBlankAmount === true && (
              <OutlinePill label={BLANK_PILL} />
            )}
            {!recipe.isActive && <OutlinePill label="비활성" />}
          </View>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.meta, { color: colors.inkMuted }]}
          >
            {`${meals} · ${formatKstDay(recipe.hiddenAt)} 삭제`}
          </Text>
          {!recipe.canPurge && (
            <View style={styles.inUse}>
              <SfSymbol
                name="lock.fill"
                size={size.iconSmall}
                color={colors.inkMuted}
              />
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[styles.inUseText, { color: colors.inkMuted }]}
              >
                {IN_USE}
              </Text>
            </View>
          )}
        </View>
        <View style={[styles.buttons, stacked && styles.buttonsStacked]}>
          {busy === "restore" ? (
            busyButton("restore")
          ) : (
            <TextButton
              label="되살리기"
              accessibilityLabel={`${recipe.name} 되살리기`}
              disabled={disabled || busy !== null}
              onPress={onRestore}
            />
          )}
          {busy === "purge" ? (
            busyButton("purge")
          ) : (
            <TextButton
              label="완전히 삭제"
              tone="danger"
              accessibilityLabel={`${recipe.name} 완전히 삭제`}
              disabled={disabled || busy !== null || !recipe.canPurge}
              onPress={onPurge}
            />
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  body: { flex: 1 },
  nameLine: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.xs,
  },
  name: { ...font.headline, flexShrink: 1 },
  meta: { ...font.subheadline, marginTop: space.xxs },
  inUse: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xxs,
    marginTop: space.xxs,
  },
  inUseText: { ...font.footnote, flexShrink: 1 },
  buttons: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: space.lg,
    rowGap: space.xs,
    marginTop: space.xs,
  },
  buttonsStacked: { flexDirection: "column", alignItems: "flex-start" },
  busy: {
    minHeight: size.hit,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xxs,
  },
  button: { ...font.subheadline, fontWeight: fontWeight.semibold },
});
