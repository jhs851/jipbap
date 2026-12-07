import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  type LayoutChangeEvent,
  StyleSheet,
  type TextInputInstance,
  View,
} from "react-native";
import type { SettingsView } from "../../../domain/settings.ts";
import {
  clearSettingsAppliedNotice,
  settingsAppliedNotice,
  useSettingsAppliedNotice,
} from "../assistant/settings-applied-notice";
import { takeStandardApplied } from "../body-profile/applied-standard";
import { BodyEntranceRow } from "../body-profile/body-entrance-row";
import { takeKcalFocus } from "../body-profile/kcal-focus-request";
import { SAVE_FAILED } from "../plan/plan-messages";
import { haptic, space } from "../theme/tokens";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { CarbFatGroup } from "./carb-fat-group";
import { CheatGroup } from "./cheat-group";
import { DislikedGroup } from "./disliked-group";
import { NutritionGroup } from "./nutrition-group";
import {
  draftFromSettings,
  FIELD_ORDER,
  groupChanged,
  type SaveGroup,
  type SettingsDraft,
  type SettingsErrorField,
  type SettingsErrors,
  sameDraft,
  withGroup,
} from "./settings-draft";
import { SettingsGuide } from "./settings-guide";
import { INVALID, SAVED } from "./settings-messages";
import {
  SETTINGS_QUERY_KEY,
  saveCarbFatStandard,
  saveDislikedIngredients,
  saveSettings,
} from "./settings-requests";

type SettingsFormProps = {
  settings: SettingsView;
  /** 맨 위 오류 칸이 보이게 스크롤한다 (이 부품 맨 위에서 잰 y, 5.3) */
  onScrollTo: (y: number) => void;
};

type Notice = { kind: "done" | "failure"; text: string };

/** 묶음 하나의 저장 결과 */
type GroupOutcome =
  | { group: SaveGroup; kind: "saved"; settings: Partial<SettingsView> }
  | {
      group: SaveGroup;
      kind: "rejected";
      errors: { field: SettingsErrorField; code: string }[];
    }
  | { group: SaveGroup; kind: "unexpected" };

const SETTINGS_WRITE_KEY = ["settings-write"] as const;
const ALL_GROUPS: readonly SaveGroup[] = ["standard", "carbFat", "disliked"];

/** 칸이 놓인 묶음 (스크롤 자리) */
const SECTION_OF: Record<SettingsErrorField, string> = {
  dailyKcal: "nutrition",
  dailyProteinG: "nutrition",
  dailyCarbG: "carbFat",
  dailyFatG: "carbFat",
  cheatWeekday: "cheat",
  cheatSlot: "cheat",
  dislikedIngredients: "disliked",
};

async function saveGroup(
  group: SaveGroup,
  draft: SettingsDraft,
): Promise<GroupOutcome> {
  if (group === "standard") {
    const { dailyKcal, dailyProteinG, cheatWeekday, cheatSlot } = draft;
    const outcome = await saveSettings({
      dailyKcal,
      dailyProteinG,
      cheatWeekday,
      cheatSlot,
    });
    if (outcome.kind === "success") {
      return { group, kind: "saved", settings: outcome.body.settings };
    }
    return outcome.kind === "rejected"
      ? { group, kind: "rejected", errors: outcome.body.errors }
      : { group, kind: "unexpected" };
  }
  if (group === "disliked") {
    const outcome = await saveDislikedIngredients(draft.dislikedIngredients);
    if (outcome.kind === "success") {
      return {
        group,
        kind: "saved",
        settings: { dislikedIngredients: outcome.body.dislikedIngredients },
      };
    }
    return outcome.kind === "rejected"
      ? {
          group,
          kind: "rejected",
          errors: outcome.body.errors.map(({ code }) => ({
            field: "dislikedIngredients" as const,
            code,
          })),
        }
      : { group, kind: "unexpected" };
  }
  const { dailyCarbG, dailyFatG } = draft;
  const outcome = await saveCarbFatStandard({ dailyCarbG, dailyFatG });
  if (outcome.kind === "success") {
    return {
      group,
      kind: "saved",
      settings: {
        dailyCarbG: outcome.body.dailyCarbG,
        dailyFatG: outcome.body.dailyFatG,
      },
    };
  }
  return outcome.kind === "rejected"
    ? { group, kind: "rejected", errors: outcome.body.errors }
    : { group, kind: "unexpected" };
}

/**
 * 설정의 저장 단추가 맡는 부분 (docs/design-v2.md 5.1~5.3, 13.5~13.7): 하루 영양 기준, 탄수화물·지방 참고값, 치팅밀,
 * 싫어하는 재료, 안내 상자, 저장 단추와 그 알림 줄.
 * - 저장 단추를 눌러야 저장된다. 바뀐 묶음의 API만 부르고(여럿이면 함께), 바뀐 것이 없으면 요청 없이 완료로 본다 (13.7).
 * - 일부만 성공하면 성공한 묶음은 "저장한 값"이 되고, 실패한 묶음의 입력은 남는다. 다시 누르면 남은 묶음만 보낸다.
 * - 입력이 거절되면 맨 위 오류 칸이 보이게 스크롤하고 VoiceOver 포커스를 그 칸의 오류 줄로 옮긴다 (5.3).
 * - 저장하는 동안에도 칸은 고칠 수 있고 저장 단추만 누를 수 없다 (5.3).
 * - 다시 읽은 서버 값은 입력 중인 칸(저장하지 않은 값)이 없을 때만 칸에 넣는다 (5.1).
 * - 화면을 떠날 때 입력을 되돌리는 일은 화면(settings-screen)이 이 부품을 새로 그려서 한다 (5.3).
 * - 말로 시키기로 설정 줄을 적용한 뒤(18.2)에는 서버에서 바뀐 칸만 새 값으로 바꾸고 다른 칸의 입력은 남긴다.
 *   같은 칸이면 서버 값이 이긴다 (적용한 것이 마지막 저장). 저장 단추 아래에 완료 알림 줄.
 */
export function SettingsForm({ settings, onScrollTo }: SettingsFormProps) {
  const queryClient = useQueryClient();
  const [baseline, setBaseline] = useState(() => draftFromSettings(settings));
  const [draft, setDraft] = useState(baseline);
  const [errors, setErrors] = useState<SettingsErrors>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [focus, setFocus] = useState<{
    field: SettingsErrorField;
    token: number;
  } | null>(null);
  const sectionY = useRef(new Map<string, number>());
  const kcalRef = useRef<TextInputInstance>(null);

  // 추천 화면의 **기준 직접 넣기**로 돌아왔으면 칼로리 칸에 커서 (design-v3 48.1 이동 표 끝 줄). 칸은 화면 맨 위 묶음이라 보인다
  useFocusEffect(
    useCallback(() => {
      if (!takeKcalFocus()) return;
      const frame = requestAnimationFrame(() => kcalRef.current?.focus());
      return () => cancelAnimationFrame(frame);
    }, []),
  );
  const dirty = !sameDraft(draft, baseline);
  const appliedNotice = useSettingsAppliedNotice();

  // 다시 나타나 서버 값을 다시 읽었을 때: 입력 중이 아니면 새 값으로 (5.1). 렌더 중에 맞춘다 (React 문서의 "prop이 바뀔 때 state 맞추기")
  const [loadedFrom, setLoadedFrom] = useState(settings);
  if (settings !== loadedFrom) {
    setLoadedFrom(settings);
    const loaded = draftFromSettings(settings);
    // 추천 기준을 저장했으면(design-v3 48.4) 입력 중이어도 칼로리·단백질 두 칸만 새 값으로 덮는다 (48.7의 5.1 고침)
    const standardApplied = takeStandardApplied();
    if (!dirty) {
      setBaseline(loaded);
      setDraft(loaded);
    } else if (standardApplied) {
      const standard = {
        dailyKcal: loaded.dailyKcal,
        dailyProteinG: loaded.dailyProteinG,
      };
      setBaseline((current) => ({ ...current, ...standard }));
      setDraft((current) => ({ ...current, ...standard }));
    } else if (settingsAppliedNotice() !== null) {
      const previous = draftFromSettings(loadedFrom);
      const changed = Object.fromEntries(
        (Object.keys(loaded) as (keyof SettingsDraft)[])
          .filter((key) => loaded[key] !== previous[key])
          .map((key) => [key, loaded[key]]),
      ) as Partial<SettingsDraft>;
      setBaseline((current) => ({ ...current, ...changed }));
      setDraft((current) => ({ ...current, ...changed }));
    }
  }

  function change(patch: Partial<SettingsDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
    clearSettingsAppliedNotice();
    // 완료 알림은 다시 고치기 시작하면 사라진다 (5.3)
    setNotice((current) => (current?.kind === "done" ? null : current));
  }

  const write = useMutation({
    mutationKey: SETTINGS_WRITE_KEY,
    mutationFn: (sent: SettingsDraft) =>
      Promise.all(
        ALL_GROUPS.filter((group) => groupChanged(group, sent, baseline)).map(
          (group) => saveGroup(group, sent),
        ),
      ),
    onSuccess: (outcomes, sent) => {
      const saved = outcomes.flatMap((outcome) =>
        outcome.kind === "saved" ? [outcome] : [],
      );
      if (saved.length > 0) {
        const merged = Object.assign(
          {},
          ...saved.map((outcome) => outcome.settings),
        ) as Partial<SettingsView>;
        queryClient.setQueryData<SettingsView>(SETTINGS_QUERY_KEY, (current) =>
          current === undefined ? current : { ...current, ...merged },
        );
        const normalized = { ...draftFromSettings({ ...settings, ...merged }) };
        // 성공한 묶음은 "저장한 값"이 된다. 저장하는 동안 그 묶음을 더 고쳤으면 입력은 남긴다
        setBaseline((current) =>
          saved.reduce(
            (next, outcome) => withGroup(next, normalized, outcome.group),
            current,
          ),
        );
        setDraft((current) =>
          saved.reduce(
            (next, outcome) =>
              groupChanged(outcome.group, current, sent)
                ? next
                : withGroup(next, normalized, outcome.group),
            current,
          ),
        );
        // 하루 합계의 상태 표시·참고값은 바뀐 기준으로 바로 다시 판정된다 (안내 상자, 13.5)
        queryClient.invalidateQueries({ queryKey: ["week-plan"] });
      }
      const nextErrors: SettingsErrors = {};
      for (const outcome of outcomes) {
        if (outcome.kind !== "rejected") continue;
        for (const { field, code } of outcome.errors) {
          Object.assign(nextErrors, { [field]: code });
        }
      }
      setErrors(nextErrors);
      if (outcomes.some((outcome) => outcome.kind === "rejected")) {
        setNotice({ kind: "failure", text: INVALID });
        const first = FIELD_ORDER.find((field) => nextErrors[field]);
        if (first !== undefined) {
          setFocus((current) => ({
            field: first,
            token: (current?.token ?? 0) + 1,
          }));
          const y = sectionY.current.get(SECTION_OF[first]);
          if (y !== undefined) onScrollTo(y);
        }
        haptic.error();
        return;
      }
      if (outcomes.some((outcome) => outcome.kind === "unexpected")) {
        setNotice({ kind: "failure", text: SAVE_FAILED });
        // 서버에서는 저장됐을 수도 있어 조용히 다시 읽는다 (1.17). 입력 중인 칸은 덮지 않는다 (5.1)
        queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEY });
        haptic.error();
        return;
      }
      setNotice({ kind: "done", text: SAVED });
      haptic.success();
    },
  });

  function save() {
    // 빠르게 두 번 누르면 한 번만 (단추의 처리 중 표시는 다음 그리기 때 반영된다)
    if (queryClient.isMutating({ mutationKey: SETTINGS_WRITE_KEY }) > 0) return;
    setNotice(null);
    clearSettingsAppliedNotice();
    if (dirty) {
      write.mutate(draft);
      return;
    }
    setErrors({});
    setNotice({ kind: "done", text: SAVED });
    haptic.success();
  }

  const layout = (key: string) => (event: LayoutChangeEvent) =>
    sectionY.current.set(key, event.nativeEvent.layout.y);

  return (
    <>
      <View onLayout={layout("nutrition")}>
        <NutritionGroup
          draft={draft}
          errors={errors}
          focus={focus}
          onChange={change}
          entrance={<BodyEntranceRow place="settings" />}
          kcalRef={kcalRef}
        />
      </View>
      <View onLayout={layout("carbFat")}>
        <CarbFatGroup
          draft={draft}
          errors={errors}
          focus={focus}
          onChange={change}
        />
      </View>
      <View onLayout={layout("cheat")}>
        <CheatGroup
          draft={draft}
          errors={errors}
          focus={focus}
          onChange={change}
        />
      </View>
      <View onLayout={layout("disliked")}>
        <DislikedGroup
          draft={draft}
          errors={errors}
          focus={focus}
          onChange={change}
        />
      </View>
      <SettingsGuide />
      <View style={styles.save}>
        <PrimaryButton
          label="저장"
          busy={write.isPending}
          busyLabel="저장 중…"
          onPress={save}
        />
      </View>
      {notice !== null ? (
        <View style={styles.notice}>
          <NoticeLine kind={notice.kind} text={notice.text} />
        </View>
      ) : appliedNotice !== null ? (
        <View style={styles.notice}>
          <NoticeLine kind="done" text={appliedNotice} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  save: { marginTop: space.md, paddingHorizontal: space.md },
  notice: { marginTop: space.xs, paddingHorizontal: space.md },
});
