import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { RatingReminders } from "../../../domain/rating-reminder.ts";
import type { SettingsView } from "../../../domain/settings.ts";
import { SAVE_FAILED } from "../plan/plan-messages";
import { haptic } from "../theme/tokens";
import {
  SETTINGS_QUERY_KEY,
  saveRatingReminders,
  useSettings,
} from "./settings-requests";

const REFUSED = "이 항목을 확인해 주세요.";

/**
 * 평가 요청 알림의 켜짐·시각 (docs/design-v2.md 11.5, F2-40). 바꾸면 바로 보이고 뒤에서 저장한다(장보기 체크 3.5와 같은 방식).
 * 저장 중에 또 바꾸면 앞 저장이 끝난 뒤 마지막 값을 보낸다. 실패하면 마지막으로 저장된 값으로 돌아가고 묶음 아래 문구, 진동 error.
 * 저장된 값은 설정 캐시에 넣는다 (위젯의 끼니 시각 useMealDoneTimes가 같은 값을 읽는다).
 */
export function useRatingReminders() {
  const queryClient = useQueryClient();
  const settings = useSettings();
  const [shown, setShown] = useState<RatingReminders | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const saving = useRef(false);
  const latest = useRef<RatingReminders | null>(null);

  const saved = settings.data?.ratingReminders;
  const value = shown ?? saved ?? null;

  async function flush() {
    if (saving.current) return;
    const next = latest.current;
    if (next === null) return;
    saving.current = true;
    latest.current = null;
    const outcome = await saveRatingReminders(next);
    saving.current = false;
    if (outcome.kind === "success") {
      queryClient.setQueryData<SettingsView>(SETTINGS_QUERY_KEY, (current) =>
        current === undefined
          ? current
          : { ...current, ratingReminders: outcome.body.ratingReminders },
      );
      if (latest.current !== null) {
        flush();
        return;
      }
      setShown(null);
      return;
    }
    // 실패: 그 뒤에 또 바꾼 값도 버리고 마지막으로 저장된 값으로 돌아간다
    latest.current = null;
    setShown(null);
    setNotice(outcome.kind === "rejected" ? REFUSED : SAVE_FAILED);
    if (outcome.kind === "unexpected") {
      // 서버에서는 저장됐을 수도 있어 조용히 다시 읽는다 (1.17)
      queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEY });
    }
    haptic.error();
  }

  function change(next: RatingReminders) {
    setShown(next);
    setNotice(null);
    latest.current = next;
    flush();
  }

  return { value, notice, change };
}
