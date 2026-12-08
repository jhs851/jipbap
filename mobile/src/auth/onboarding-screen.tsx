import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  type HostInstance,
  Keyboard,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  type TextInputInstance,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { SettingsView } from "../../../domain/settings.ts";
import { takeStandardApplied } from "../body-profile/applied-standard";
import { ONBOARDING_ENTRANCE_NOTE } from "../body-profile/body-consent-messages";
import { BodyEntranceRow } from "../body-profile/body-entrance-row";
import {
  clearBodyStandardNotice,
  useBodyStandardNotice,
} from "../body-profile/body-standard-notice";
import { takeKcalFocus } from "../body-profile/kcal-focus-request";
import { useBodyConsent } from "../body-profile/use-body-consent";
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
import { afterKeyboardHidden } from "../ui/after-keyboard-hidden";
import type { FieldErrorFocusRequest } from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { LoadError } from "../ui/load-error";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { TextButton } from "../ui/text-button";
import { useRevealNoticeOn } from "../ui/use-reveal-notice-on";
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
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  // 몸 정보 입구가 보일 때만 꼬리말 끝 문장을 더한다 (48.1)
  const bodyEntranceShown = useBodyConsent()?.storage.version != null;

  const kcalRef = useRef<TextInputInstance>(null);
  // 추천 기준 화면에서 돌아왔을 때 하루 기준 묶음 아래 완료 알림 줄 (48.4). 다음 입력에 지운다
  const standardNotice = useBodyStandardNotice();
  const nutritionHeaderRef = useRef<HostInstance>(null);
  const standardNoticeRef = useRef<HostInstance>(null);
  // 알림 줄이 생기면 하루 영양 기준 머리말을 위 끝으로, 그래도 알림이 가리면 알림이 보이게 (48.2). 막대가 없는 화면이라 위 끝은 위 안전 영역
  useRevealNoticeOn({
    notice: standardNotice,
    scrollRef,
    noticeRef: standardNoticeRef,
    headingRef: nutritionHeaderRef,
    visibleTop: insets.top,
  });

  // 추천 기준 화면에서 돌아옴 (48.1·48.4): 저장했으면 칼로리·단백질 칸이 새 값(입력 중이었어도 덮음),
  // **기준 직접 넣기**면 칼로리 칸에 커서
  useFocusEffect(
    useCallback(() => {
      if (takeStandardApplied()) {
        const saved =
          queryClient.getQueryData<SettingsView>(SETTINGS_QUERY_KEY);
        if (saved !== undefined) {
          setDraft((old) =>
            old === null
              ? old
              : {
                  ...old,
                  dailyKcal: String(saved.dailyKcal),
                  dailyProteinG: String(saved.dailyProteinG),
                },
          );
        }
      }
      const frame = takeKcalFocus()
        ? requestAnimationFrame(() => kcalRef.current?.focus())
        : null;
      return () => {
        if (frame !== null) cancelAnimationFrame(frame);
        // 다른 화면으로 가면 완료 알림 줄은 지운다 (v2 1.11)
        clearBodyStandardNotice();
      };
    }, [queryClient]),
  );

  const loaded = settings.data;
  const baseline = loaded === undefined ? null : draftFromSettings(loaded);
  const current = draft ?? baseline;

  function change(patch: Partial<SettingsDraft>) {
    if (current === null) return;
    clearBodyStandardNotice();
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
      // 34.3: 먼저 키보드를 내린다. 맨 위 오류 칸으로 스크롤하고 VoiceOver 포커스를 옮기는 것은 그 오류 줄이 그려진 뒤
      // (revealError). 칸에 커서를 다시 놓지 않는다 (키보드가 다시 올라와 문구를 가린다)
      Keyboard.dismiss();
      setErrors(nextErrors);
      setFailure(INVALID);
      const first = FIELD_ORDER.find((field) => nextErrors[field]);
      if (first !== undefined) {
        setFocus((old) => ({ field: first, token: (old?.token ?? 0) + 1 }));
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

  /**
   * 맨 위 오류 줄이 그려지면: 키보드가 다 내려간 뒤 그 줄의 아래 끝이 화면 아래 16 위에 오게 스크롤한다
   * (줄 바로 위가 그 칸이라 칸과 문구가 함께 보인다. 위쪽이면 맨 위로). 그다음 VoiceOver 포커스를 그 줄로.
   */
  function revealError({ view, focus }: FieldErrorFocusRequest) {
    afterKeyboardHidden(() => {
      const scroll = scrollRef.current;
      const content = scroll?.getInnerViewRef() ?? null;
      if (scroll === null || content === null) {
        focus();
        return;
      }
      view.measureLayout(content, (_x, y, _width, height) => {
        scroll.measure((_left, _top, _scrollWidth, scrollHeight) => {
          const visible = scrollHeight - insets.bottom;
          scroll.scrollTo({
            y: Math.max(0, y + height + space.md - visible),
            animated: true,
          });
          focus();
        });
      });
    });
  }

  return (
    <AuthScroll
      testID="onboarding-screen"
      scrollRef={scrollRef}
      scrollToOverflowEnabled
      topBand
    >
      <View style={styles.head}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          accessibilityRole="header"
          style={[styles.title, { color: colors.ink }]}
        >
          {ONBOARDING_TITLE}
        </Text>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.body, { color: colors.inkMuted }]}
        >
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
          <NutritionGroup
            draft={current}
            errors={errors}
            focus={focus}
            onChange={change}
            onErrorFocusRequest={revealError}
            entrance={<BodyEntranceRow place="onboarding" />}
            footerNote={
              bodyEntranceShown ? ONBOARDING_ENTRANCE_NOTE : undefined
            }
            kcalRef={kcalRef}
            headerRef={nutritionHeaderRef}
          />
          {standardNotice !== null && (
            <View ref={standardNoticeRef} style={styles.standardNotice}>
              <NoticeLine kind="done" text={standardNotice} />
            </View>
          )}
          <DislikedGroup
            draft={current}
            errors={errors}
            focus={focus}
            onChange={change}
            onErrorFocusRequest={revealError}
            footer={ONBOARDING_DISLIKED_FOOTER}
          />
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
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.note, { color: colors.inkMuted }]}
        >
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
  standardNotice: { marginTop: space.xs, paddingHorizontal: space.md },
  skip: {
    alignItems: "center",
    gap: space.xxs,
    marginTop: space.xs,
    paddingHorizontal: space.md,
    paddingBottom: space.lg,
  },
  note: { ...font.footnote, textAlign: "center" },
});
