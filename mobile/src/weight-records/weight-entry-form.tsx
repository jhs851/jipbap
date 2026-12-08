import { useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect, usePreventRemove } from "expo-router";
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
  type ScrollViewInstance,
  StyleSheet,
  Text,
  type TextInputInstance,
  View,
} from "react-native";
import type { WeightRecordView } from "../../../domain/body-profile.ts";
import type {
  BodyFieldErrorCode,
  WeightRecordField,
} from "../../../domain/body-profile-input.ts";
import { storageConsentHref } from "../body-profile/body-consent-paths";
import {
  formatBodyDate,
  formatTenths,
} from "../body-profile/body-profile-format";
import {
  CHECK_INPUT,
  DISCARD,
  DISCARD_BODY,
  DISCARD_KEEP,
  DISCARD_TITLE,
  SAVING,
  STORAGE_CONSENT_NEEDED,
} from "../body-profile/body-profile-messages";
import { recommendationHref } from "../body-profile/body-profile-paths";
import {
  BODY_PROFILE_QUERY_KEY,
  RECOMMENDATION_QUERY_KEY,
  WEIGHT_RECORDS_QUERY_KEY,
} from "../body-profile/body-profile-requests";
import { useBodyConsent } from "../body-profile/use-body-consent";
import { SAVE_FAILED } from "../plan/plan-messages";
import { font, haptic, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormFieldError } from "../ui/form-field-error";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { ReadableScroll } from "../ui/readable-scroll";
import { SecondaryButton } from "../ui/secondary-button";
import { useRevealFieldError } from "../ui/use-reveal-field-error";
import { useDeleteWeightRecord } from "./use-delete-weight-record";
import {
  bodyOf,
  draftChanged,
  draftOf,
  precheck,
  WEIGHT_FIELD_ORDER,
  type WeightEntryDraft,
} from "./weight-entry-draft";
import { WeightEntryGroup } from "./weight-entry-group";
import {
  existingDayNoteOf,
  healthEditNoteOf,
  recordFieldErrorText,
} from "./weight-record-format";
import {
  DELETE_RECORD,
  DELETING,
  SAVE,
  savedText,
} from "./weight-record-messages";
import { setWeightRecordNotice } from "./weight-record-notice";
import type { WeightEntryVia } from "./weight-record-paths";
import { saveWeightRecord } from "./weight-record-requests";

type WeightEntryFormProps = {
  /** 고치는 줄. 넣기면 null */
  record: WeightRecordView | null;
  /** 마지막으로 읽은 최신순 목록 (넣기의 그날 기록 설명 줄, 지우기 경고창 본문. 49.11: 다시 읽지 않는다) */
  records: readonly WeightRecordView[];
  today: string;
  /** 다시 계산 길 (49.4). 없으면 한 화면 뒤로 */
  via: WeightEntryVia | undefined;
};

type FieldErrors = Partial<Record<WeightRecordField, BodyFieldErrorCode>>;

/** ① 시트를 열고 돌아왔을 때 이어서 할 일: 저장 전에 연 시트(다시 동의 전)인지, 저장이 403으로 거절돼 연 시트인지 */
type ConsentReturn = "before-save" | "rejected";

/** 저장·지우기에 성공해 떠날 곳 (막힘이 풀린 다음 그리기 뒤에 간다) */
type Leave = "back" | "recommendation";

/**
 * 몸무게 넣기·고치기 화면의 칸과 저장·지우기 (docs/design-v3/19-weight-records.md 49.3).
 * - 보내기 전에 서버와 같은 검사(precheck), 통과하면 `PUT /api/weight-records/{date}`
 * - 거절되면 키보드를 내리고 맨 위 오류 칸으로 스크롤, VoiceOver는 그 칸 아래 문구 (48.3과 같은 순서)
 * - ① 다시 동의 전이면 저장 전에 ① 시트, 저장이 403이면 ① 시트. 동의하고 돌아오면 같은 내용을 다시 보낸다 (47.2)
 * - 성공: 한 화면 뒤로 가서 그 화면의 완료 알림 줄. 다시 계산 길이면 이 화면 대신 추천 기준 화면 (알림 줄 없음, 49.4)
 * - 저장 단추는 몸무게 칸이 비었거나, 고치기에서 아무것도 바꾸지 않았으면 누를 수 없다
 * - 뒤로 가기: 바뀐 칸이 있으면 버리기 경고창(v2 4.6), 저장·지우는 중에는 막힘
 */
export function WeightEntryForm({
  record,
  records,
  today,
  via,
}: WeightEntryFormProps) {
  const colors = useColors();
  const queryClient = useQueryClient();
  const headerHeight = useHeaderHeight();
  const consent = useBodyConsent();
  const editing = record !== null;
  const [loaded] = useState(() => draftOf(record, today));
  const [draft, setDraft] = useState(loaded);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [focus, setFocus] = useState<{
    field: WeightRecordField;
    token: number;
  } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [leave, setLeave] = useState<Leave | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const fieldViews = useRef(new Map<WeightRecordField, HostInstance>());
  // 맨 위 오류 줄이 그려지면: 키보드가 다 내려간 뒤 그 칸 이름 줄이 머리 막대 바로 아래에 오게 스크롤하고 포커스를 그 줄로
  // (48.3 "스크롤 자리"와 같다, 49.3)
  const revealError = useRevealFieldError({
    scrollRef,
    visibleTop: headerHeight,
    fieldViews,
  });
  const weightRef = useRef<TextInputInstance>(null);
  const consentReturn = useRef<{
    reason: ConsentReturn;
    openedWith: typeof consent;
  } | null>(null);
  const remove = useDeleteWeightRecord({
    records,
    today,
    onDeleted: () => {
      refreshRecords();
      setLeave("back");
    },
  });
  const busy = saving || remove.deleting;
  const dirty = draftChanged(draft, loaded);
  const canSave = draft.weightKg !== "" && (!editing || dirty);

  const latest = useRef({ consent, submit });
  latest.current = { consent, submit };

  // 처음 열 때 몸무게 칸에 커서 (넣기, 49.3 칸 표)
  useEffect(() => {
    if (!editing) weightRef.current?.focus();
  }, [editing]);

  // 성공 뒤 떠나기: 막힘(usePreventRemove)이 풀린 다음 그리기 뒤에 간다
  useEffect(() => {
    if (leave === "back") router.back();
    if (leave === "recommendation") {
      router.replace(recommendationHref("settings", "recalc"));
    }
  }, [leave]);

  // ① 시트를 닫고 돌아왔을 때: 동의했으면 같은 내용을 다시 보내고, 403 뒤에 동의하지 않았으면 실패 알림 줄 (47.2)
  useFocusEffect(
    useCallback(() => {
      const pending = consentReturn.current;
      if (pending === null) return;
      consentReturn.current = null;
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

  usePreventRemove(
    (dirty || busy) && !discarding && leave === null,
    ({ repeat }) => {
      // 저장·지우는 중에는 떠나지 않는다 (49.3)
      if (busy) return;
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
    },
  );

  function refreshRecords() {
    void queryClient.invalidateQueries({ queryKey: WEIGHT_RECORDS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: BODY_PROFILE_QUERY_KEY });
  }

  function change(patch: Partial<WeightEntryDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) {
        delete next[key as WeightRecordField];
      }
      return next;
    });
  }

  function openConsentSheet(reason: ConsentReturn) {
    consentReturn.current = { reason, openedWith: consent };
    router.push(storageConsentHref("screen"));
  }

  function reject(nextErrors: FieldErrors) {
    Keyboard.dismiss();
    setErrors(nextErrors);
    setFailure(CHECK_INPUT);
    const first = WEIGHT_FIELD_ORDER.find(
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
    if (busy) return;
    setFailure(null);
    remove.clearFailure();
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
    const outcome = await saveWeightRecord(draft.date, bodyOf(draft));
    setSaving(false);
    switch (outcome.kind) {
      case "saved":
        haptic.success();
        refreshRecords();
        if (via === "recalc") {
          // 저장하면 이 화면 대신 추천 기준 화면. 완료 알림 줄은 없앤다 (49.4)
          queryClient.removeQueries({ queryKey: RECOMMENDATION_QUERY_KEY });
          setLeave("recommendation");
          return;
        }
        if (via === "recommendation") {
          // 몸무게 없음으로 보이던 추천 기준 화면으로 돌아가 다시 읽는다
          void queryClient.invalidateQueries({
            queryKey: RECOMMENDATION_QUERY_KEY,
          });
        } else {
          setWeightRecordNotice(
            savedText(
              formatBodyDate(draft.date, today),
              formatTenths(Number(draft.weightKg)),
            ),
          );
        }
        setLeave("back");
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

  /** 칸의 위 끝(칸 이름 줄)을 잴 뷰를 붙인다 (오류 칸으로 가는 스크롤) */
  function fieldRef(field: WeightRecordField): Ref<HostInstance> {
    return (view) => {
      if (view === null) return;
      fieldViews.current.set(field, view);
      return () => {
        fieldViews.current.delete(field);
      };
    };
  }

  function errorOf(field: WeightRecordField): ReactNode {
    const code = errors[field];
    if (code === undefined) return null;
    return (
      <FormFieldError
        message={recordFieldErrorText(field, code)}
        focusToken={focus?.field === field ? focus.token : undefined}
        onFocusRequest={(request) => revealError(field, request)}
      />
    );
  }

  const healthNote = record === null ? null : healthEditNoteOf(record);
  const existingNote = editing
    ? null
    : existingDayNoteOf(records.find((other) => other.date === draft.date));

  return (
    <ReadableScroll
      testID="weight-entry-screen"
      scrollRef={scrollRef}
      scrollToOverflowEnabled
    >
      {healthNote !== null && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.guide, { color: colors.inkMuted }]}
          testID="weight-entry-health-note"
        >
          {healthNote}
        </Text>
      )}
      <WeightEntryGroup
        draft={draft}
        editing={editing}
        today={today}
        onChange={change}
        errorOf={errorOf}
        invalid={(field) => errors[field] !== undefined}
        weightRef={weightRef}
        fieldRef={fieldRef}
        disabled={busy}
      />
      {existingNote !== null && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.below, { color: colors.inkMuted }]}
          testID="weight-entry-existing-note"
        >
          {existingNote}
        </Text>
      )}
      <View style={styles.actions}>
        <PrimaryButton
          label={SAVE}
          busy={saving}
          busyLabel={SAVING}
          disabled={!canSave || remove.deleting}
          onPress={() => void submit()}
        />
        {failure !== null && <NoticeLine kind="failure" text={failure} />}
      </View>
      {record !== null && (
        <View style={styles.actions}>
          <SecondaryButton
            label={DELETE_RECORD}
            tone="danger"
            busy={remove.deleting}
            busyLabel={DELETING}
            disabled={saving}
            onPress={() => {
              setFailure(null);
              remove.confirm(record);
            }}
          />
          {remove.failure !== null && (
            <NoticeLine kind="failure" text={remove.failure} />
          )}
        </View>
      )}
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  // 묶음 위 설명 줄 (몸 정보 입력 화면의 안내와 같은 자리, 48.3). 아래 24는 묶음의 위 여백이 맡는다
  guide: {
    ...font.footnote,
    paddingHorizontal: space.md,
    paddingTop: space.md,
  },
  // 묶음 아래 설명 줄: 꼬리말과 같은 자리 (v2 묶음 꼬리말)
  below: {
    ...font.footnote,
    marginTop: space.xs,
    paddingHorizontal: space.md * 2,
  },
  actions: { gap: space.xs, marginTop: space.lg, paddingHorizontal: space.md },
});
