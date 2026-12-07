import { useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking } from "react-native";
import { todayInKorea } from "../../../domain/today.ts";
import { storageConsentHref } from "../body-profile/body-consent-paths";
import { formatBodyDate } from "../body-profile/body-profile-format";
import { useBodyConsent } from "../body-profile/use-body-consent";
import { haptic } from "../theme/tokens";
import type { NoticeKind } from "../ui/notice-line";
import {
  importedNotice,
  limitedNotice,
  NO_NEW_RECORD,
  READ_FAILED,
  SEND_FAILED,
} from "./health-app-messages";
import { markHealthLinked, runHealthSync } from "./health-app-store";
import { askReadPermission } from "./health-kit";
import type { HealthSyncResult } from "./health-sync";
import { refreshBodyRecords } from "./refresh-body-records";

export type HealthNotice = { kind: NoticeKind; text: string };

/** 단추가 무엇으로 시작했는가: 처음 연결은 읽은 줄이 0이면 문구가 없고(설명 칸이 알린다), 지금 가져오기는 **새 기록이 없습니다.** */
type Start = "link" | "again";

/**
 * 건강 앱 묶음의 단추 동작 (design-v3 51.4).
 * - ①이 유효하지 않으면 ① 시트를 먼저 띄우고, 동의하면 이어서 한다 (F3-32 5번). 거절·닫음은 아무 일도 없다
 * - 서버가 403 body_consent_required면 ① 시트, 동의하면 다시 보낸다 (못 보낸 값은 다시 읽힌다)
 * - **아이폰 설정 열기** 뒤 돌아오면 조용히 다시 읽고, 새 줄이 오면 완료 알림 줄
 * - 알림 줄은 이 화면을 떠나면 지운다 (51.7, v2 1.11)
 */
export function useHealthImport() {
  const queryClient = useQueryClient();
  const consent = useBodyConsent();
  const [notices, setNotices] = useState<HealthNotice[]>([]);
  // ① 시트를 연 까닭과 그때의 동의 값 (body-input-form과 같은 방법: 시트가 동의하면 /api/me가 새 값이 된다)
  const consentReturn = useRef<{
    start: Start;
    openedWith: typeof consent;
  } | null>(null);
  const settingsOpened = useRef(false);

  function show(result: HealthSyncResult, start: Start | "settings") {
    if (result.kind === "done") {
      if (result.saved > 0) refreshBodyRecords(queryClient);
      const next: HealthNotice[] = [];
      if (result.saved > 0) {
        next.push({
          kind: "done",
          text: importedNotice(result.saved, result.skipped),
        });
      } else if (start === "again" || (start === "link" && result.rows > 0)) {
        next.push({ kind: "done", text: NO_NEW_RECORD });
      }
      if (result.limitedFrom !== null) {
        const today = todayInKorea(new Date());
        next.push({
          kind: "notice",
          text: limitedNotice(formatBodyDate(result.limitedFrom, today)),
        });
      }
      // 설정에서 돌아와 다시 읽었을 때는 새 줄이 올 때만 알린다 (51.4 아이폰 설정 열기)
      if (start === "settings" && result.saved === 0) return;
      setNotices(next);
      if (result.saved > 0) haptic.success();
      return;
    }
    if (start === "settings" || result.kind === "not_asked") return;
    if (result.kind === "consent_required") {
      openConsentSheet(start);
      return;
    }
    setNotices([
      {
        kind: "failure",
        text: result.kind === "read_failed" ? READ_FAILED : SEND_FAILED,
      },
    ]);
    haptic.error();
  }

  async function run(start: Start) {
    setNotices([]);
    if (start === "link") {
      try {
        await askReadPermission();
      } catch {
        setNotices([{ kind: "failure", text: READ_FAILED }]);
        haptic.error();
        return;
      }
      markHealthLinked();
    }
    show(await runHealthSync({ showProgress: true }), start);
  }

  function openConsentSheet(start: Start) {
    consentReturn.current = { start, openedWith: consent };
    router.push(storageConsentHref("screen"));
  }

  function begin(start: Start) {
    if (consent?.storage.status !== "agreed") {
      openConsentSheet(start);
      return;
    }
    void run(start);
  }

  const latest = useRef({ consent, run });
  latest.current = { consent, run };

  useFocusEffect(
    useCallback(() => {
      // ① 시트를 닫고 돌아옴: 새로 동의했을 때만 이어서 한다
      const pending = consentReturn.current;
      consentReturn.current = null;
      if (pending !== null) {
        const now = latest.current.consent;
        if (now !== pending.openedWith && now?.storage.status === "agreed") {
          void latest.current.run(pending.start);
        }
      }
      return () => setNotices([]);
    }, []),
  );

  // show는 렌더마다 새로 만들어지지만 쓰는 값(queryClient, setNotices)은 바뀌지 않는다
  // biome-ignore lint/correctness/useExhaustiveDependencies: 위 설명
  useEffect(() => {
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener("change", (state) => {
      const reappeared = state === "active" && previous !== "active";
      previous = state;
      // 앱을 다시 열면 지난 실패 알림 줄은 지운다: 못 보낸 기록은 이때 다시 보내므로 "보내지 못했습니다"가 남으면 틀린 말이 된다
      if (reappeared) {
        setNotices((current) =>
          current.filter((notice) => notice.kind !== "failure"),
        );
      }
      if (reappeared && settingsOpened.current) {
        settingsOpened.current = false;
        void runHealthSync({ showProgress: false }).then((result) =>
          show(result, "settings"),
        );
      }
    });
    return () => subscription.remove();
  }, []);

  return {
    notices,
    link: () => begin("link"),
    importAgain: () => begin("again"),
    openSettings: () => {
      setNotices([]);
      settingsOpened.current = true;
      void Linking.openSettings();
    },
  };
}
