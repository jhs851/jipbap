import type { Ref } from "react";
import { type HostInstance, StyleSheet, View } from "react-native";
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
 * 줄마다 스스로 읽지 않는다: 계산 뒤 첫 줄만 폼이 읽힌다 (뒤 줄이 앞 줄을 끊지 않게, 15.3 "계산 뒤 화면 자리" VoiceOver).
 */
export function NutritionCalcResults({
  lines,
  twoMeals = false,
  ref,
  firstLineRef,
}: {
  lines: readonly CalcLine[];
  /** 두 끼 레시피면 채운 결과 문구 뒤에 "한 끼 몫은 그 반입니다." (design-v3 38.1 5번) */
  twoMeals?: boolean;
  /** 계산 뒤 보이게 할 결과 줄 묶음 (15.3 "계산 뒤 화면 자리" 2단계) */
  ref?: Ref<HostInstance>;
  /** 그 묶음의 첫 줄 */
  firstLineRef?: Ref<HostInstance>;
}) {
  return (
    <View ref={ref} style={styles.lines}>
      {lines.map((line, index) => (
        <View
          key={line.kind}
          ref={index === 0 ? firstLineRef : undefined}
          collapsable={false}
        >
          {lineElement(line, twoMeals)}
        </View>
      ))}
    </View>
  );
}

/** 줄의 문장 (보이는 글과 VoiceOver가 읽는 글) */
export function calcLineText(line: CalcLine, twoMeals: boolean): string {
  switch (line.kind) {
    case "failed":
      return line.text;
    case "filled":
      return `${line.refill ? REFILLED_FILLED : "재료로 계산해 칸을 채웠습니다. 저장해야 반영됩니다."}${twoMeals ? " 한 끼 몫은 그 반입니다." : ""}`;
    case "none":
      return "계산할 수 있는 재료가 없습니다.";
    case "largeForOneMeal":
      return largeForOneMealNotice(formatNumber(line.kcal));
    case "blankAmount":
      return blankAmountExcludedLine(line.names);
    case "noAmount":
      return `양념·기름 빠짐: ${line.names}. 분량이 없는 재료는 계산에 넣지 않았습니다.`;
    case "noNutrition":
      return `영양 값이 없는 재료 빠짐: ${line.names}. 그만큼 직접 더해 주세요.`;
  }
}

function lineElement(line: CalcLine, twoMeals: boolean) {
  const text = calcLineText(line, twoMeals);
  switch (line.kind) {
    case "failed":
      return <NoticeLine kind="failure" text={text} announce={false} />;
    case "filled":
      return (
        <NoticeLine
          kind="done"
          text={text}
          action={{ label: "되돌리기", onPress: line.onUndo }}
          announce={false}
        />
      );
    default:
      return <NoticeLine kind="notice" text={text} announce={false} />;
  }
}

const styles = StyleSheet.create({
  lines: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    gap: space.xxs,
  },
});
