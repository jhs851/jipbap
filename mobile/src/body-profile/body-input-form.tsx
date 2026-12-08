import { useQueryClient } from "@tanstack/react-query";
import {
  router,
  useFocusEffect,
  useLocalSearchParams,
  usePreventRemove,
} from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import {
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Alert,
  type HostInstance,
  Keyboard,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type {
  BodyProfileReadView,
  WeightRecordView,
} from "../../../domain/body-profile.ts";
import type {
  BodyFieldErrorCode,
  BodyProfileField,
} from "../../../domain/body-profile-input.ts";
import { readHealthHeight } from "../health-app/read-health-height";
import { SAVE_FAILED } from "../plan/plan-messages";
import { font, haptic, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormFieldError } from "../ui/form-field-error";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { ReadableScroll } from "../ui/readable-scroll";
import { useRevealFieldError } from "../ui/use-reveal-field-error";
import { BodyActivityGroup } from "./body-activity-group";
import { BodyBasicGroup } from "./body-basic-group";
import { BodyBmrGroup } from "./body-bmr-group";
import {
  ONBOARDING_STORAGE_CONSENT_SCREEN_PATH,
  storageConsentHref,
} from "./body-consent-paths";
import { BodyGoalGroup } from "./body-goal-group";
import {
  BODY_FIELD_ORDER,
  type BodyInputDraft,
  bodyOf,
  draftChanged,
  draftFromRead,
  precheck,
  withHealthHeight,
} from "./body-input-draft";
import {
  fieldErrorText,
  goalFooterOf,
  weightSecondNoteOf,
} from "./body-profile-format";
import {
  CHECK_INPUT,
  DISCARD,
  DISCARD_BODY,
  DISCARD_KEEP,
  DISCARD_TITLE,
  INPUT_GUIDE,
  SAVE_AND_RECOMMEND,
  SAVING,
  STORAGE_CONSENT_NEEDED,
} from "./body-profile-messages";
import {
  type BodyPlace,
  type InputFocus,
  recommendationHref,
} from "./body-profile-paths";
import {
  BODY_PROFILE_QUERY_KEY,
  RECOMMENDATION_QUERY_KEY,
  saveBodyProfile,
  WEIGHT_RECORDS_QUERY_KEY,
} from "./body-profile-requests";
import { BodySexHeightGroup } from "./body-sex-height-group";
import { BodyStrengthGroup } from "./body-strength-group";
import { useBodyConsent } from "./use-body-consent";

type BodyInputFormProps = {
  place: BodyPlace;
  read: BodyProfileReadView;
  records: readonly WeightRecordView[];
  today: string;
  /** 저장에 성공해 추천 화면으로 가기 직전. 제목을 **몸 정보 고치기**로 (추천 화면의 뒤로 단추 글자, 48.3·48.4) */
  onSaved: () => void;
};

type FieldErrors = Partial<Record<BodyProfileField, BodyFieldErrorCode>>;

/** ① 시트를 열고 돌아왔을 때 이어서 할 일: 저장 전에 연 시트(다시 동의 전)인지, 저장이 403으로 거절돼 연 시트인지 */
type ConsentReturn = "before-save" | "rejected";

/**
 * 몸 정보 입력 화면의 칸과 저장 (docs/design-v3/18-body-profile.md 48.3).
 * - 보내기 전에 서버와 같은 검사(precheck)로 먼저 보고, 통과하면 `PUT /api/body-profile`
 * - 거절(앞 검사·서버)되면 키보드를 먼저 내리고 맨 위 오류 칸으로 스크롤, VoiceOver 포커스는 그 칸 아래 문구 (34.3과 같은 순서)
 * - ① 다시 동의 전이면 저장 전에 ① 시트, 저장이 403이면 ① 시트. 동의하고 돌아오면 같은 내용을 다시 보낸다 (47.2 셋째·넷째 줄)
 * - 성공하면 추천 기준 화면으로 밀어 들어간다. 이 화면은 스택에 남고 저장한 값이 "불러온 값"이 된다
 * - 뒤로 가기: 바뀐 칸이 있으면 버리기 경고창(v2 4.6), 저장 중에는 막힘
 */
export function BodyInputForm({
  place,
  read,
  records,
  today,
  onSaved,
}: BodyInputFormProps) {
  const colors = useColors();
  const queryClient = useQueryClient();
  const headerHeight = useHeaderHeight();
  const consent = useBodyConsent();
  const { focus: focusParam } = useLocalSearchParams<{ focus?: InputFocus }>();
  const [loaded, setLoaded] = useState(() =>
    draftFromRead(read, records, today),
  );
  const [draft, setDraft] = useState(loaded);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [focus, setFocus] = useState<{
    field: BodyProfileField;
    token: number;
  } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const fieldViews = useRef(new Map<BodyProfileField, HostInstance>());
  // 맨 위 오류 줄이 그려지면: 키보드가 다 내려간 뒤 그 칸 이름 줄이 머리 막대 바로 아래에 오게 스크롤하고 포커스를 그 줄로
  const revealError = useRevealFieldError({
    scrollRef,
    visibleTop: headerHeight,
    fieldViews,
  });
  // ① 시트를 연 까닭과 그때의 동의 값. 시트가 동의를 저장하면 /api/me를 다시 읽어 값이 새것으로 바뀐다
  const consentReturn = useRef<{
    reason: ConsentReturn;
    openedWith: typeof consent;
  } | null>(null);
  const sectionY = useRef<Partial<Record<InputFocus, number>>>({});
  const pendingFocus = useRef(focusParam);
  const dirty = draftChanged(draft, loaded);

  const latest = useRef({ consent, submit });
  latest.current = { consent, submit };

  // ① 시트를 닫고 돌아왔을 때: 동의했으면 같은 내용을 다시 보내고, 403 뒤에 동의하지 않았으면 실패 알림 줄 (47.2)
  useFocusEffect(
    useCallback(() => {
      const pending = consentReturn.current;
      if (pending === null) return;
      consentReturn.current = null;
      // 403 뒤에는 앱이 아는 값이 아직 "동의함"일 수 있다: 시트에서 새로 동의했을 때(값이 바뀜)만 다시 보낸다
      const now = latest.current.consent;
      if (now !== pending.openedWith && now?.storage.status === "agreed") {
        void latest.current.submit();
        return;
      }
      if (pending.reason === "rejected") {
        setFailure(STORAGE_CONSENT_NEEDED);
        haptic.error();
      }
    }, []),
  );

  usePreventRemove((dirty || saving) && !discarding, ({ repeat }) => {
    // 저장 중에는 떠나지 않는다 (48.3 동작 표)
    if (saving) return;
    Alert.alert(DISCARD_TITLE, DISCARD_BODY, [
      { text: DISCARD_KEEP, style: "cancel" },
      {
        text: DISCARD,
        style: "destructive",
        onPress: () => {
          setDiscarding(true);
          repeat();
        },
      },
    ]);
  });

  function change(patch: Partial<BodyInputDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) {
        delete next[key as BodyProfileField];
      }
      if (patch.bmrKcal !== undefined) delete next.bmrMeasuredOn;
      return next;
    });
  }

  function openConsentSheet(reason: ConsentReturn) {
    consentReturn.current = { reason, openedWith: consent };
    router.push(
      place === "onboarding"
        ? ONBOARDING_STORAGE_CONSENT_SCREEN_PATH
        : storageConsentHref("screen"),
    );
  }

  function reject(nextErrors: FieldErrors) {
    // 34.3 순서: 키보드를 먼저 내린다. 스크롤·VoiceOver 포커스는 맨 위 오류 줄이 그려진 뒤 (revealError)
    Keyboard.dismiss();
    setErrors(nextErrors);
    setFailure(CHECK_INPUT);
    const first = BODY_FIELD_ORDER.find(
      (field) => nextErrors[field] !== undefined,
    );
    if (first !== undefined) {
      setFocus((current) => ({
        field: first,
        token: (current?.token ?? 0) + 1,
      }));
    }
    haptic.error();
  }

  async function submit() {
    if (saving) return;
    setFailure(null);
    const checked = precheck(draft, today);
    if (checked.length > 0) {
      reject(Object.fromEntries(checked.map((e) => [e.field, e.code])));
      return;
    }
    if (consent !== null && consent.storage.status !== "agreed") {
      openConsentSheet("before-save");
      return;
    }
    Keyboard.dismiss();
    setSaving(true);
    const outcome = await saveBodyProfile(bodyOf(draft));
    setSaving(false);
    switch (outcome.kind) {
      case "saved":
        setErrors({});
        setLoaded(draft);
        queryClient.removeQueries({ queryKey: RECOMMENDATION_QUERY_KEY });
        void queryClient.invalidateQueries({
          queryKey: BODY_PROFILE_QUERY_KEY,
        });
        void queryClient.invalidateQueries({
          queryKey: WEIGHT_RECORDS_QUERY_KEY,
        });
        onSaved();
        router.push(recommendationHref(place, "input"));
        return;
      case "invalid":
        reject(
          Object.fromEntries(outcome.errors.map((e) => [e.field, e.code])),
        );
        return;
      case "consent_required":
        openConsentSheet("rejected");
        return;
      case "failed":
        setFailure(SAVE_FAILED);
        haptic.error();
        return;
    }
  }

  /** 칸의 위 끝(칸 이름 줄)을 잴 뷰를 붙인다 (오류 칸으로 가는 스크롤, 48.3 "스크롤 자리") */
  function fieldRef(field: BodyProfileField): Ref<HostInstance> {
    return (view) => {
      if (view === null) return;
      fieldViews.current.set(field, view);
      return () => {
        fieldViews.current.delete(field);
      };
    };
  }

  /**
   * 추천 화면의 **목표 새로 정하기**·**기초대사량 고치기**로 왔으면 그 묶음이 머리 막대 아래에 오게 (48.4 2번).
   * 처음 열 때와, 스택에 남아 있던 이 화면으로 돌아올 때(주소의 focus가 바뀜) 모두. 한 번 옮기면 focus를 지운다.
   */
  function scrollToPendingFocus() {
    const target = pendingFocus.current;
    if (target === undefined) return;
    const y = sectionY.current[target];
    if (y === undefined) return;
    pendingFocus.current = undefined;
    scrollRef.current?.scrollTo({
      y: Math.max(-headerHeight, y - headerHeight),
      animated: false,
    });
    router.setParams({ focus: undefined });
  }

  // 빈 키 칸을 건강 앱의 최근 키로 채운다 (51.6). 처음 불러온 값에도 넣어, 채운 것만으로 "버리기" 경고창이 뜨지 않게 한다
  // biome-ignore lint/correctness/useExhaustiveDependencies: 화면을 열 때 한 번만 읽는다
  useEffect(() => {
    if (loaded.heightCm !== "") return;
    let cancelled = false;
    void readHealthHeight().then((height) => {
      if (cancelled || height === null) return;
      setLoaded((current) => withHealthHeight(current, height));
      setDraft((current) => withHealthHeight(current, height));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const latestScroll = useRef(scrollToPendingFocus);
  latestScroll.current = scrollToPendingFocus;
  useEffect(() => {
    if (focusParam === undefined) return;
    pendingFocus.current = focusParam;
    latestScroll.current();
  }, [focusParam]);

  function sectionLayout(target: InputFocus) {
    return (event: LayoutChangeEvent) => {
      sectionY.current[target] = event.nativeEvent.layout.y;
      scrollToPendingFocus();
    };
  }

  function errorOf(field: BodyProfileField): ReactNode {
    const code = errors[field];
    if (code === undefined) return null;
    return (
      <FormFieldError
        message={fieldErrorText(field, code, {
          today,
          goalKind: draft.goalKind,
        })}
        focusToken={focus?.field === field ? focus.token : undefined}
        onFocusRequest={(request) => revealError(field, request)}
      />
    );
  }

  function invalid(field: BodyProfileField): boolean {
    return errors[field] !== undefined;
  }

  return (
    <ReadableScroll
      testID="body-input-screen"
      scrollRef={scrollRef}
      scrollToOverflowEnabled
    >
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.guide, { color: colors.inkMuted }]}
      >
        {INPUT_GUIDE}
      </Text>
      <BodyBasicGroup
        draft={draft}
        onChange={change}
        errorOf={errorOf}
        fieldRef={fieldRef}
        invalid={invalid}
        weightSecondNote={weightSecondNoteOf(read, today)}
        disabled={saving}
      />
      <View onLayout={sectionLayout("bmr")}>
        <BodyBmrGroup
          draft={draft}
          today={today}
          onChange={change}
          errorOf={errorOf}
          fieldRef={fieldRef}
          invalid={invalid}
          disabled={saving}
        />
      </View>
      {draft.bmrKcal === "" && (
        <BodySexHeightGroup
          draft={draft}
          onChange={change}
          errorOf={errorOf}
          fieldRef={fieldRef}
          invalid={invalid}
          disabled={saving}
          today={today}
        />
      )}
      <BodyActivityGroup
        value={draft.activity}
        onChange={(activity) => change({ activity })}
        error={errorOf("activity")}
        fieldRef={fieldRef("activity")}
        disabled={saving}
      />
      <BodyStrengthGroup
        value={draft.strengthTraining}
        onChange={(strengthTraining) => change({ strengthTraining })}
        error={errorOf("strengthTraining")}
        fieldRef={fieldRef("strengthTraining")}
        disabled={saving}
      />
      <View onLayout={sectionLayout("goal")}>
        <BodyGoalGroup
          draft={draft}
          footer={goalFooterOf({
            kind: draft.goalKind,
            weightKg: draft.weightKg,
            amountKg: draft.goalAmountKg,
            weeks: draft.goalWeeks,
            saved: read.profile,
            today,
          })}
          onChange={change}
          errorOf={errorOf}
          fieldRef={fieldRef}
          invalid={invalid}
          disabled={saving}
        />
      </View>
      <View style={styles.save}>
        <PrimaryButton
          label={SAVE_AND_RECOMMEND}
          busy={saving}
          busyLabel={SAVING}
          onPress={() => void submit()}
        />
        {failure !== null && <NoticeLine kind="failure" text={failure} />}
      </View>
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  guide: {
    ...font.footnote,
    paddingHorizontal: space.md,
    paddingTop: space.md,
  },
  // 안내 아래 24는 첫 묶음의 위 여백(24)이 맡는다
  save: { gap: space.xs, marginTop: space.lg, paddingHorizontal: space.md },
});
