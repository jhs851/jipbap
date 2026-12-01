import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  type LayoutChangeEvent,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { SettingsView } from "../../../domain/settings.ts";
import { SAVE_FAILED } from "../plan/plan-messages";
import { DislikedGroup } from "../settings/disliked-group";
import { NutritionGroup } from "../settings/nutrition-group";
import {
  draftFromSettings,
  FIELD_ORDER,
  type SettingsDraft,
  type SettingsErrorField,
  type SettingsErrors,
} from "../settings/settings-draft";
import { INVALID } from "../settings/settings-messages";
import {
  SETTINGS_QUERY_KEY,
  saveDislikedIngredients,
  saveSettings,
  useSettings,
} from "../settings/settings-requests";
import { font, haptic, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { TextButton } from "../ui/text-button";
import { useAuth } from "./auth-context";
import {
  ONBOARDING_BODY,
  ONBOARDING_DISLIKED_FOOTER,
  ONBOARDING_SKIP_NOTE,
  ONBOARDING_TITLE,
} from "./auth-messages";
import { AuthScroll } from "./auth-scroll";

/**
 * 온보딩 (docs/design-v3/04-account.md 34.3, F3-09): 승인 직후 한 번. 탭 바·내비게이션 막대 없음.
 * 하루 영양 기준(칼로리·단백질)과 싫어하는 재료만 묻는다. 칸의 처음 값은 서버 설정 값(승인 때 만든 기본값).
 * **저장하고 시작**은 바뀐 칸만 저장하고(v2 13.7), **건너뛰기**는 저장하지 않는다. 둘 다 표시를 지우고 식단 탭으로.
 */
export function OnboardingScreen() {
  const colors = useColors();
  const queryClient = useQueryClient();
  const settings = useSettings();
  const { finishOnboarding } = useAuth();
  const [draft, setDraft] = useState<SettingsDraft | null>(null);
  const [errors, setErrors] = useState<SettingsErrors>({});
  const [focus, setFocus] = useState<{
    field: SettingsErrorField;
    token: number;
  } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const sectionY = useRef(new Map<string, number>());

  const loaded = settings.data;
  const baseline = loaded === undefined ? null : draftFromSettings(loaded);
  const current = draft ?? baseline;

  function change(patch: Partial<SettingsDraft>) {
    if (current === null) return;
    setDraft({ ...current, ...patch });
    setErrors((old) => {
      const next = { ...old };
      for (const key of Object.keys(patch))
        delete next[key as SettingsErrorField];
      return next;
    });
  }

  async function save() {
    if (saving || current === null || loaded === undefined || baseline === null)
      return;
    const standardChanged =
      current.dailyKcal !== baseline.dailyKcal ||
      current.dailyProteinG !== baseline.dailyProteinG;
    const dislikedChanged =
      current.dislikedIngredients !== baseline.dislikedIngredients;
    if (!standardChanged && !dislikedChanged) {
      finishOnboarding();
      return;
    }
    setSaving(true);
    setFailure(null);
    const results = await Promise.all([
      standardChanged
        ? saveSettings({
            dailyKcal: current.dailyKcal,
            dailyProteinG: current.dailyProteinG,
            cheatWeekday: loaded.cheatWeekday,
            cheatSlot: loaded.cheatSlot,
          })
        : null,
      dislikedChanged
        ? saveDislikedIngredients(current.dislikedIngredients)
        : null,
    ]);
    setSaving(false);
    const [standard, disliked] = results;
    const nextErrors: SettingsErrors = {};
    if (standard?.kind === "rejected") {
      for (const { field, code } of standard.body.errors)
        nextErrors[field] = code;
    }
    if (disliked?.kind === "rejected") {
      for (const { code } of disliked.body.errors) {
        nextErrors.dislikedIngredients = code;
      }
    }
    // 저장된 묶음은 설정 화면이 다시 읽을 값이 된다
    if (standard?.kind === "success" || disliked?.kind === "success") {
      queryClient.setQueryData<SettingsView>(SETTINGS_QUERY_KEY, (old) =>
        old === undefined
          ? old
          : {
              ...old,
              ...(standard?.kind === "success" ? standard.body.settings : {}),
              ...(disliked?.kind === "success"
                ? { dislikedIngredients: disliked.body.dislikedIngredients }
                : {}),
            },
      );
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setFailure(INVALID);
      const first = FIELD_ORDER.find((field) => nextErrors[field]);
      if (first !== undefined) {
        setFocus((old) => ({ field: first, token: (old?.token ?? 0) + 1 }));
        const y = sectionY.current.get(
          first === "dislikedIngredients" ? "disliked" : "nutrition",
        );
        if (y !== undefined) scrollRef.current?.scrollTo({ y, animated: true });
      }
      haptic.error();
      return;
    }
    if (standard?.kind === "unexpected" || disliked?.kind === "unexpected") {
      setFailure(SAVE_FAILED);
      haptic.error();
      return;
    }
    haptic.success();
    finishOnboarding();
  }

  const layout = (key: string) => (event: LayoutChangeEvent) =>
    sectionY.current.set(key, event.nativeEvent.layout.y);

  return (
    <AuthScroll testID="onboarding-screen" scrollRef={scrollRef}>
      <View style={styles.head}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: colors.ink }]}
        >
          {ONBOARDING_TITLE}
        </Text>
        <Text style={[styles.body, { color: colors.inkMuted }]}>
          {ONBOARDING_BODY}
        </Text>
      </View>
      {current === null ? (
        settings.isError ? (
          <LoadError
            onRetry={() => void settings.refetch()}
            retrying={settings.isFetching}
          />
        ) : (
          <View testID="onboarding-skeleton">
            <FormGroup header="하루 영양 기준" skeletonHeight={size.row * 2} />
            <FormGroup header="싫어하는 재료" skeletonHeight={size.row * 2} />
          </View>
        )
      ) : (
        <>
          <View onLayout={layout("nutrition")}>
            <NutritionGroup
              draft={current}
              errors={errors}
              focus={focus}
              onChange={change}
            />
          </View>
          <View onLayout={layout("disliked")}>
            <DislikedGroup
              draft={current}
              errors={errors}
              focus={focus}
              onChange={change}
              footer={ONBOARDING_DISLIKED_FOOTER}
            />
          </View>
          <View style={styles.save}>
            <PrimaryButton
              label="저장하고 시작"
              busy={saving}
              busyLabel="저장 중…"
              onPress={() => void save()}
            />
            {failure !== null && <NoticeLine kind="failure" text={failure} />}
          </View>
        </>
      )}
      <View style={styles.skip}>
        <TextButton
          label="건너뛰기"
          disabled={saving}
          onPress={finishOnboarding}
        />
        <Text style={[styles.note, { color: colors.inkMuted }]}>
          {ONBOARDING_SKIP_NOTE}
        </Text>
      </View>
    </AuthScroll>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.xs, paddingHorizontal: space.md, paddingTop: space.xl },
  title: { ...font.title2 },
  body: { ...font.body },
  save: { gap: space.xs, marginTop: space.lg, paddingHorizontal: space.md },
  skip: {
    alignItems: "center",
    gap: space.xxs,
    marginTop: space.xs,
    paddingHorizontal: space.md,
    paddingBottom: space.lg,
  },
  note: { ...font.footnote, textAlign: "center" },
});
