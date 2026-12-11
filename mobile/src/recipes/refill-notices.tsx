import { StyleSheet, View } from "react-native";
import { TOPIC, withParticle } from "../text/korean-particle";
import { space } from "../theme/tokens";
import { NoticeLine } from "../ui/notice-line";
import {
  REFILL_FAILED,
  REFILL_NONE,
  refillDoneLine,
  refillNoNutritionLine,
} from "./blank-amount-messages";
import type { RefillResult } from "./use-nutrition-calc";

type RefillNoticesProps = {
  result: Exclude<RefillResult, { kind: "pending" }>;
  ingredientName: string;
};

/**
 * 분량 빈 줄을 채워 저절로 돈 계산의 결과 (design-v3 58.7-5 4번): 채운 분량 칸 아래 알림 줄.
 * 영양 묶음은 화면 밖일 수 있어 채운 자리에서 알린다. 영양 값 없는 재료면 그 아래 4에 한 줄 더 (★19).
 */
export function RefillNotices({ result, ingredientName }: RefillNoticesProps) {
  return (
    <View style={styles.wrap} testID="refill-notice">
      {result.kind === "failed" ? (
        <NoticeLine kind="failure" text={REFILL_FAILED} />
      ) : result.kind === "done" ? (
        <NoticeLine
          kind="done"
          text={refillDoneLine(result.before, result.after)}
        />
      ) : (
        <NoticeLine kind="notice" text={REFILL_NONE} />
      )}
      {result.kind !== "failed" && result.noNutrition && (
        <NoticeLine
          kind="notice"
          text={refillNoNutritionLine(withParticle(ingredientName, TOPIC))}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // 칸 아래 표시 자리 (1.7): 좌우 16, 위아래 8, 줄 사이 4
  wrap: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    gap: space.xxs,
  },
});
