import { useQueryClient } from "@tanstack/react-query";
import { router, Stack, usePreventRemove } from "expo-router";
import { Fragment, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  type HostInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { RecipeImpact } from "../../../domain/ingredient-manage.ts";
import { font, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { SecondaryButton } from "../ui/secondary-button";
import { confirmTextOf, IMPACT_FOOTER } from "./change-confirm-text";
import { ImpactRow } from "./impact-row";
import { SUMMARY_PADDING } from "./ingredient-sizes";
import { pendingIngredientChange } from "./pending-ingredient-change";
import {
  type LeaveTo,
  leaveTo,
  performDelete,
  performUnitChange,
} from "./perform-ingredient-change";

/**
 * 바뀌는 것 확인 화면 (design-v3 58.4, 공통 부품): 지우기(58.5)와 단위 바꾸기(58.6-3)가 같이 쓴다. 재료 화면 위로 밀어 들어오고
 * 뒤로 버튼이 곧 취소다. 물음 → 요약 묶음 → 알림 줄 → 레시피 영향 묶음 → (★17) 그대로 두는 레시피 → 마지막 문장 → 진행 단추.
 * 이 화면이 곧 확인이라 진행 단추는 경고창 없이 바로 한다. 처리 중에는 뒤로·쓸기·탭 다시 누르기를 막는다.
 * 진행 단추는 맨 아래에 있다 (아래 고정 막대 없음: 바뀌는 것을 지나쳐야 누를 수 있게).
 */
export function ChangeConfirmScreen() {
  const colors = useColors();
  const queryClient = useQueryClient();
  // 미리 보기를 받은 뒤 열린 화면이라 그 값을 그대로 쓴다 (다시 읽지 않는다)
  const [change] = useState(pendingIngredientChange);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<LeaveTo | null>(null);
  const questionRef = useRef<HostInstance>(null);

  // 화면이 열리면 VoiceOver 초점은 물음 (58.4 1번)
  useEffect(() => {
    const handle = findNodeHandle(questionRef.current);
    if (typeof handle === "number") {
      AccessibilityInfo.setAccessibilityFocus(handle);
    }
  }, []);

  // 성공 뒤 떠나기: 처리 중 막힘이 풀린 다음 그리기 뒤에 간다
  useEffect(() => {
    if (leaving !== null) leaveTo(leaving);
  }, [leaving]);

  usePreventRemove(busy, () => {});

  // 저장소가 비었으면(앱이 다시 그려짐 등) 볼 것이 없어 재료 화면으로 돌아간다
  useEffect(() => {
    if (change === null) router.back();
  }, [change]);
  if (change === null) return null;

  const text = confirmTextOf(change);
  const { preview } = change;
  const name = preview.ingredient.name;

  async function proceed() {
    if (busy || change === null) return;
    setBusy(true);
    setFailure(null);
    const result =
      change.kind === "delete"
        ? await performDelete(queryClient, {
            id: change.preview.ingredient.id,
            name,
          })
        : await performUnitChange(
            queryClient,
            { id: change.preview.ingredient.id, from: change.preview.from },
            change.preview.to,
            true,
          );
    setBusy(false);
    if (result.kind === "leave") setLeaving(result.to);
    else setFailure(result.failure);
  }

  function impactGroup(
    header: string,
    impacts: readonly RecipeImpact[],
    kept: boolean,
  ) {
    return (
      <FormGroup
        header={header}
        footer={kept ? undefined : IMPACT_FOOTER}
        testID={kept ? "kept-group" : "impact-group"}
      >
        {impacts.map((impact) => (
          <ImpactRow
            key={impact.id}
            impact={impact}
            ingredientName={name}
            keptLine={kept ? text.keptLine : null}
            showLineChange={text.showLineChange}
          />
        ))}
      </FormGroup>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: text.title, gestureEnabled: !busy }} />
      <ReadableScroll testID="ingredient-change-screen">
        <Text
          ref={questionRef}
          lineBreakStrategyIOS="hangul-word"
          accessibilityRole="header"
          style={[styles.question, { color: colors.ink }]}
        >
          {text.question}
        </Text>
        <View style={[styles.summary, { backgroundColor: colors.surface }]}>
          {text.summary.map((sentence, index) => (
            <Fragment key={sentence}>
              {index > 0 && (
                <View
                  style={[styles.separator, { backgroundColor: colors.line }]}
                />
              )}
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[styles.sentence, { color: colors.ink }]}
              >
                {sentence}
              </Text>
            </Fragment>
          ))}
        </View>
        {text.notices.length > 0 && (
          <View style={styles.notices}>
            {text.notices.map((notice) => (
              <NoticeLine key={notice} kind="notice" text={notice} />
            ))}
          </View>
        )}
        {preview.recipes.length > 0 &&
          impactGroup(text.impactHeader, preview.recipes, false)}
        {preview.keptRecipes.length > 0 &&
          impactGroup(text.keptHeader, preview.keptRecipes, true)}
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.last, { color: colors.inkMuted }]}
        >
          {text.last}
        </Text>
        <View style={styles.button}>
          <SecondaryButton
            label={text.button}
            busyLabel={text.busy}
            busy={busy}
            tone="danger"
            onPress={() => void proceed()}
          />
        </View>
        {failure !== null && (
          <View style={styles.failure} testID="ingredient-change-failure">
            <NoticeLine kind="failure" text={failure} />
          </View>
        )}
        <View style={styles.bottom} />
      </ReadableScroll>
    </>
  );
}

const styles = StyleSheet.create({
  question: {
    ...font.title2,
    paddingHorizontal: space.md,
    paddingTop: space.md,
  },
  summary: {
    marginTop: space.md,
    marginHorizontal: space.md,
    borderRadius: radius.group,
    overflow: "hidden",
  },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
  sentence: {
    ...font.body,
    paddingVertical: SUMMARY_PADDING,
    paddingHorizontal: space.md,
  },
  notices: {
    marginTop: space.xs,
    paddingHorizontal: space.md,
    gap: space.xxs,
  },
  last: {
    ...font.footnote,
    marginTop: space.lg,
    paddingHorizontal: space.md,
  },
  button: { marginTop: space.xs, paddingHorizontal: space.md },
  failure: { marginTop: space.xs, paddingHorizontal: space.md },
  bottom: { height: space.lg },
});
