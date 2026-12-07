import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useBodyConsent } from "../body-profile/use-body-consent";
import { healthAppState, runHealthSync } from "./health-app-store";
import { healthAvailable } from "./health-kit";
import { refreshBodyRecords } from "./refresh-body-records";

/**
 * 앱이 앞에 올 때 저절로 읽기 (design-v3 51.4 끝, F3-33 1·6·7번).
 * - 연결했고(`healthLinked`) ①이 유효할 때만. 앱을 열 때와 다시 앞에 올 때마다 한 번
 * - 위젯·백그라운드에서는 읽지 않는다: 이 부품은 앱 화면 묶음 안에서만 돌고, 앞에 온(active) 때만 부른다
 * - 아무 문구도 띄우지 않는다 (실패도 조용히, 다음에 다시). 새 줄이 오면 몸무게 기록·지금 몸무게를 다시 읽는다
 */
export function HealthForegroundSync() {
  const queryClient = useQueryClient();
  const consent = useBodyConsent();
  const agreed = consent?.storage.status === "agreed";
  const latest = useRef({ agreed, queryClient });
  latest.current = { agreed, queryClient };

  useEffect(() => {
    function syncQuietly() {
      if (!latest.current.agreed || !healthAppState().linked) return;
      if (!healthAvailable()) return;
      void runHealthSync({ showProgress: false }).then((result) => {
        if (result.kind === "done" && result.saved > 0) {
          refreshBodyRecords(latest.current.queryClient);
        }
      });
    }

    // 앱을 열 때 (① 상태를 처음 알게 된 때)
    if (agreed && AppState.currentState === "active") syncQuietly();
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener("change", (state) => {
      const reappeared = state === "active" && previous !== "active";
      previous = state;
      if (reappeared) syncQuietly();
    });
    return () => subscription.remove();
  }, [agreed]);

  return null;
}
