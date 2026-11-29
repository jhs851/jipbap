import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import type { SettingsView } from "../../../domain/settings.ts";
import { SAVE_FAILED } from "../plan/plan-messages";
import { haptic, space } from "../theme/tokens";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { CheatGroup } from "./cheat-group";
import { NutritionGroup } from "./nutrition-group";
import {
  draftFromSettings,
  type SettingsDraft,
  type SettingsErrors,
  sameDraft,
} from "./settings-draft";
import { SettingsGuide } from "./settings-guide";
import { INVALID, SAVED } from "./settings-messages";
import { SETTINGS_QUERY_KEY, saveSettings } from "./settings-requests";

type SettingsFormProps = {
  settings: SettingsView;
};

type Notice = { kind: "done" | "failure"; text: string };

const SETTINGS_WRITE_KEY = ["settings-write"] as const;

/**
 * 설정의 저장 단추가 맡는 부분 (docs/design-v2.md 5.1~5.3, 13.7): 하루 영양 기준, 치팅밀, 안내 상자, 저장 단추와 그 알림 줄.
 * - 저장 단추를 눌러야 저장된다. 바뀐 것이 없으면 요청 없이 완료로 본다 (13.7).
 * - 저장하는 동안에도 칸은 고칠 수 있고 저장 단추만 누를 수 없다 (5.3).
 * - 다시 읽은 서버 값은 입력 중인 칸(저장하지 않은 값)이 없을 때만 칸에 넣는다 (5.1).
 * - 화면을 떠날 때 입력을 되돌리는 일은 화면(settings-screen)이 이 부품을 새로 그려서 한다 (5.3).
 */
export function SettingsForm({ settings }: SettingsFormProps) {
  const queryClient = useQueryClient();
  const [baseline, setBaseline] = useState(() => draftFromSettings(settings));
  const [draft, setDraft] = useState(baseline);
  const [errors, setErrors] = useState<SettingsErrors>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const dirty = !sameDraft(draft, baseline);

  // 다시 나타나 서버 값을 다시 읽었을 때: 입력 중이 아니면 새 값으로 (5.1). 렌더 중에 맞춘다 (React 문서의 "prop이 바뀔 때 state 맞추기")
  const [loadedFrom, setLoadedFrom] = useState(settings);
  if (settings !== loadedFrom) {
    setLoadedFrom(settings);
    if (!dirty) {
      const loaded = draftFromSettings(settings);
      setBaseline(loaded);
      setDraft(loaded);
    }
  }

  function change(patch: Partial<SettingsDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
    // 완료 알림은 다시 고치기 시작하면 사라진다 (5.3)
    setNotice((current) => (current?.kind === "done" ? null : current));
  }

  const write = useMutation({
    mutationKey: SETTINGS_WRITE_KEY,
    mutationFn: saveSettings,
    onSuccess: (outcome, sent) => {
      if (outcome.kind === "success") {
        const saved = outcome.body.settings;
        const next = draftFromSettings(saved);
        setBaseline(next);
        // 저장하는 동안 더 고친 칸이 있으면 그 입력은 남긴다
        setDraft((current) => (sameDraft(current, sent) ? next : current));
        setErrors({});
        queryClient.setQueryData<SettingsView>(SETTINGS_QUERY_KEY, (current) =>
          current === undefined ? current : { ...current, ...saved },
        );
        // 하루 합계의 상태 표시는 바뀐 기준으로 바로 다시 판정된다 (안내 상자)
        queryClient.invalidateQueries({ queryKey: ["week-plan"] });
        setNotice({ kind: "done", text: SAVED });
        haptic.success();
        return;
      }
      if (outcome.kind === "rejected") {
        setErrors(
          Object.fromEntries(
            outcome.body.errors.map((error) => [error.field, error.code]),
          ),
        );
        setNotice({ kind: "failure", text: INVALID });
      } else {
        setErrors({});
        setNotice({ kind: "failure", text: SAVE_FAILED });
      }
      haptic.error();
    },
  });

  function save() {
    // 빠르게 두 번 누르면 한 번만 (단추의 처리 중 표시는 다음 그리기 때 반영된다)
    if (queryClient.isMutating({ mutationKey: SETTINGS_WRITE_KEY }) > 0) return;
    setNotice(null);
    if (dirty) {
      write.mutate(draft);
      return;
    }
    setErrors({});
    setNotice({ kind: "done", text: SAVED });
    haptic.success();
  }

  return (
    <>
      <NutritionGroup draft={draft} errors={errors} onChange={change} />
      <CheatGroup draft={draft} errors={errors} onChange={change} />
      <SettingsGuide />
      <View style={styles.save}>
        <PrimaryButton
          label="저장"
          busy={write.isPending}
          busyLabel="저장 중…"
          onPress={save}
        />
      </View>
      {notice !== null && (
        <View style={styles.notice}>
          <NoticeLine kind={notice.kind} text={notice.text} />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  save: { marginTop: space.md, paddingHorizontal: space.md },
  notice: { marginTop: space.xs, paddingHorizontal: space.md },
});
