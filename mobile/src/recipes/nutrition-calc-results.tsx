import { StyleSheet, View } from "react-native";
import { formatNumber } from "../plan/plan-format";
import { space } from "../theme/tokens";
import { NoticeLine } from "../ui/notice-line";
import {
  blankAmountExcludedLine,
  REFILLED_FILLED,
} from "./blank-amount-messages";
import { largeForOneMealNotice } from "./recipe-draft-messages";
import type { CalcLine } from "./use-nutrition-calc";

/**
 * "재료로 계산" 칸 아래의 결과 알림 줄들 (docs/design-v2.md 15.3, 15.4): 좌우 16, 위아래 8, 줄 사이 4.
 * 색만으로 구분하지 않는다 (줄마다 아이콘 모양과 "빠짐" 글자).
 */
export function NutritionCalcResults({
  lines,
  twoMeals = false,
}: {
  lines: readonly CalcLine[];
  /** 두 끼 레시피면 채운 결과 문구 뒤에 "한 끼 몫은 그 반입니다." (design-v3 38.1 5번) */
  twoMeals?: boolean;
}) {
  return (
    <View style={styles.lines}>
      {lines.map((line) => lineElement(line, twoMeals))}
    </View>
  );
}

function lineElement(line: CalcLine, twoMeals: boolean) {
  switch (line.kind) {
    case "failed":
      return <NoticeLine key="failed" kind="failure" text={line.text} />;
    case "filled":
      return (
        <NoticeLine
          key="filled"
          kind="done"
          text={`${line.refill ? REFILLED_FILLED : "재료로 계산해 칸을 채웠습니다. 저장해야 반영됩니다."}${twoMeals ? " 한 끼 몫은 그 반입니다." : ""}`}
          action={{ label: "되돌리기", onPress: line.onUndo }}
        />
      );
    case "none":
      return (
        <NoticeLine
          key="none"
          kind="notice"
          text="계산할 수 있는 재료가 없습니다."
        />
      );
    case "largeForOneMeal":
      return (
        <NoticeLine
          key="largeForOneMeal"
          kind="notice"
          text={largeForOneMealNotice(formatNumber(line.kcal))}
        />
      );
    case "blankAmount":
      return (
        <NoticeLine
          key="blankAmount"
          kind="notice"
          text={blankAmountExcludedLine(line.names)}
        />
      );
    case "noAmount":
      return (
        <NoticeLine
          key="noAmount"
          kind="notice"
          text={`양념·기름 빠짐: ${line.names}. 분량이 없는 재료는 계산에 넣지 않았습니다.`}
        />
      );
    case "noNutrition":
      return (
        <NoticeLine
          key="noNutrition"
          kind="notice"
          text={`영양 값이 없는 재료 빠짐: ${line.names}. 그만큼 직접 더해 주세요.`}
        />
      );
  }
}

const styles = StyleSheet.create({
  lines: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    gap: space.xxs,
  },
});
