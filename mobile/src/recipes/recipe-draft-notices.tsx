import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { RecipeDraftNotes } from "../../../domain/recipe-draft.ts";
import { RECIPE_STEPS_MAX_LENGTH } from "../../../domain/recipe-input.ts";
import { formatNumber } from "../plan/plan-format";
import { space } from "../theme/tokens";
import { NoticeLine } from "../ui/notice-line";
import {
  AI_DRAFT_NOTICE,
  dividedNotice,
  excludedNotice,
  OPEN_SAME_NAME,
  SKIPPED_OTHERS_NOTICE,
  sameNameNotice,
  stepsTruncatedNotice,
  UNKNOWN_SERVINGS_NOTICE,
  unitMismatchNotice,
} from "./recipe-draft-messages";

type RecipeDraftNoticesProps = {
  notes: RecipeDraftNotes;
  /** "그 레시피 열기": 입력 버리기 경고창(4.6)을 거쳐 그 레시피의 수정 폼으로 바뀐다 */
  onOpenSameName: (recipeId: number) => void;
  /** 4b번 줄 "분량이 빈 재료가 있습니다" (design-v3 58.7-7 3번). 폼이 지금 빈 줄로 만든다. 없으면 null */
  blankNotice: ReactNode;
};

/**
 * 말로 시키기 초안 폼 맨 위의 알림 줄들 (docs/design-v2.md 19.3 표): 늘 1번, 그 밖은 초안의 안내가 있을 때.
 * 줄 사이 4. 모두 폼에서만 보이고 저장하면 남지 않는다 (Q45 A).
 */
export function RecipeDraftNotices({
  notes,
  onOpenSameName,
  blankNotice,
}: RecipeDraftNoticesProps) {
  const same = notes.sameNameRecipe;
  return (
    <View style={styles.lines} testID="recipe-draft-notices">
      <NoticeLine kind="notice" text={AI_DRAFT_NOTICE} />
      {notes.excludedIngredients.length > 0 && (
        <NoticeLine
          kind="notice"
          text={excludedNotice(notes.excludedIngredients)}
        />
      )}
      {notes.servings.dividedToOne && notes.servings.source !== null && (
        <NoticeLine kind="notice" text={dividedNotice(notes.servings.source)} />
      )}
      {notes.servings.source === null && (
        <NoticeLine kind="notice" text={UNKNOWN_SERVINGS_NOTICE} />
      )}
      {same !== null && (
        <NoticeLine
          kind="notice"
          text={sameNameNotice(same.name, same.slot)}
          action={{
            label: OPEN_SAME_NAME,
            onPress: () => onOpenSameName(same.id),
          }}
          actionBelow
        />
      )}
      {notes.unitMismatchIngredients.length > 0 && (
        <NoticeLine
          kind="notice"
          text={unitMismatchNotice(notes.unitMismatchIngredients)}
        />
      )}
      {blankNotice !== null && (
        <View testID="recipe-form-blank-notice">{blankNotice}</View>
      )}
      {notes.stepsTruncated === true && (
        <NoticeLine
          kind="notice"
          text={stepsTruncatedNotice(formatNumber(RECIPE_STEPS_MAX_LENGTH))}
        />
      )}
      {notes.skippedOtherRequests && (
        <NoticeLine kind="notice" text={SKIPPED_OTHERS_NOTICE} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  lines: {
    paddingHorizontal: space.md,
    paddingBottom: space.xs,
    gap: space.xxs,
  },
});
