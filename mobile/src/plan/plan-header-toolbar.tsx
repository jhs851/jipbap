import { router, Stack } from "expo-router";
import { ActivityIndicator } from "react-native";
import type { WeekPlanView } from "../../../domain/week-plan-view.ts";
import { useColors } from "../theme/use-colors";
import { CONFIRMED_WEEK_SUBTITLE } from "./plan-messages";

type PlanHeaderToolbarProps = {
  /** 불러오는 중이면 undefined (막대 단추를 보이지 않는다, 1.11) */
  view: WeekPlanView | undefined;
  busy: boolean;
  confirming: boolean;
  onRegenerate: () => void;
  onConfirm: () => void;
};

/**
 * 내비게이션 막대 단추 (docs/design-v2.md 2.3 표, 1.7, 1.16). 시스템 막대 단추(Stack.Toolbar)로 그린다.
 * - 왼쪽 "…"(식단 메뉴): 초안·확정된 이번·미래 주. 항목 새로 짜기 (확정된 주는 누를 수 없음 + 부제)
 * - 오른쪽: 초안이면 강조 단추 "확정", 확정됨이면 "장보기"(장보기 탭으로)
 * - 로딩 중, 식단 없음, 과거 주: 없음
 * 저장이 진행 중이면 두 단추 모두 누를 수 없고, 확정 중이면 오른쪽이 처리 중 표시다.
 */
export function PlanHeaderToolbar({
  view,
  busy,
  confirming,
  onRegenerate,
  onConfirm,
}: PlanHeaderToolbarProps) {
  const colors = useColors();
  if (view === undefined || view.plan === null || view.period === "past") {
    return null;
  }
  const draft = view.plan.status === "draft";

  return (
    <>
      <Stack.Toolbar placement="left" tintColor={colors.accent}>
        <Stack.Toolbar.Menu
          icon="ellipsis"
          tintColor={colors.accent}
          accessibilityLabel="식단 메뉴"
          disabled={busy}
        >
          <Stack.Toolbar.MenuAction
            icon="sparkles"
            disabled={!draft}
            subtitle={draft ? undefined : CONFIRMED_WEEK_SUBTITLE}
            onPress={onRegenerate}
          >
            새로 짜기
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right" tintColor={colors.accent}>
        {confirming ? (
          <Stack.Toolbar.View>
            <ActivityIndicator
              accessibilityLabel="확정하는 중"
              color={colors.inkMuted}
            />
          </Stack.Toolbar.View>
        ) : draft ? (
          <Stack.Toolbar.Button
            variant="prominent"
            tintColor={colors.accent}
            // 강조 단추는 시스템이 흰 글자를 그려 어두운 화면의 밝은 accent 위에서 대비가 약 2:1이다 (qa BUG2-09).
            // accent 바탕 위 글자는 onAccent (1.4·1.7 "글자 onAccent 시스템 굵기"). 색만 주면 react-native-screens가 시스템 17pt 보통 굵기로 그려 시스템 모양과 같다
            style={{ color: colors.onAccent }}
            disabled={busy}
            onPress={onConfirm}
          >
            확정
          </Stack.Toolbar.Button>
        ) : (
          <Stack.Toolbar.Button
            tintColor={colors.accent}
            disabled={busy}
            onPress={() => router.navigate("/shopping")}
          >
            장보기
          </Stack.Toolbar.Button>
        )}
      </Stack.Toolbar>
    </>
  );
}
