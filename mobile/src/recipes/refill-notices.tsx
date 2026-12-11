import { type Ref, useLayoutEffect } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  StyleSheet,
  View,
} from "react-native";
import { TOPIC, withParticle } from "../text/korean-particle";
import { space } from "../theme/tokens";
import { type NoticeKind, NoticeLine } from "../ui/notice-line";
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
  /** 결과 줄이 보이게 하는 스크롤이 잴 뷰 (58.7-5 4번) */
  viewRef?: Ref<HostInstance>;
};

/**
 * 분량 빈 줄을 채워 저절로 돈 계산의 결과 (design-v3 58.7-5 4번): 채운 분량 칸 바로 아래 알림 줄.
 * 영양 묶음은 화면 밖일 수 있어 채운 자리에서 알린다. 영양 값 없는 재료면 그 아래 4에 한 줄 더 (★19).
 * VoiceOver는 줄들을 한 번에 읽는다 (줄마다 읽히면 뒤 줄이 앞 줄을 끊는다). 포커스는 옮기지 않는다.
 */
export function RefillNotices({
  result,
  ingredientName,
  viewRef,
}: RefillNoticesProps) {
  const lines = linesOf(result, ingredientName);
  const spoken = lines.map((line) => line.text).join(" ");

  // 레이아웃 효과: 같은 커밋에 새로 생긴 목표 범위 경고 줄(줄을 세워 읽음)보다 먼저 읽는다 (04-recipes 15.3 "계산 뒤 화면 자리")
  useLayoutEffect(() => {
    AccessibilityInfo.announceForAccessibility(spoken);
  }, [spoken]);

  return (
    <View ref={viewRef} style={styles.wrap} testID="refill-notice">
      {lines.map((line) => (
        <NoticeLine
          key={line.text}
          kind={line.kind}
          text={line.text}
          announce={false}
        />
      ))}
    </View>
  );
}

function linesOf(
  result: RefillNoticesProps["result"],
  ingredientName: string,
): { kind: NoticeKind; text: string }[] {
  if (result.kind === "failed")
    return [{ kind: "failure", text: REFILL_FAILED }];
  const first =
    result.kind === "done"
      ? {
          kind: "done" as const,
          text: refillDoneLine(result.before, result.after),
        }
      : { kind: "notice" as const, text: REFILL_NONE };
  return result.noNutrition
    ? [
        first,
        {
          kind: "notice",
          text: refillNoNutritionLine(withParticle(ingredientName, TOPIC)),
        },
      ]
    : [first];
}

const styles = StyleSheet.create({
  // 칸 아래 표시 자리 (1.7): 좌우 16, 위아래 8, 줄 사이 4
  wrap: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    gap: space.xxs,
  },
});
