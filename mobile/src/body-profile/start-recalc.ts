import { router } from "expo-router";
import { Alert } from "react-native";
import type { BodyProfileReadView } from "../../../domain/body-profile.ts";
import {
  STALE_ALERT_ADD,
  STALE_ALERT_CANCEL,
  STALE_ALERT_TITLE,
  STALE_ALERT_USE,
  staleAlertBody,
} from "../weight-records/weight-record-messages";
import { addWeightHref } from "../weight-records/weight-record-paths";
import { formatBodyDate, formatTenths } from "./body-profile-format";
import { recommendationHref } from "./body-profile-paths";

/**
 * 몸 정보 화면의 **하루 기준 다시 계산** (design-v3 49.4 흐름 표). 화면이 마지막으로 읽은 상태로 정한다.
 * - 오래된 몸무게: 먼저 경고창 **지금 몸무게를 먼저 넣을까요?** (몸무게 넣기 / 이 몸무게로 계산 / 취소). 막지 않는다
 * - 그 밖(오래되지 않음, 기록 없음): 추천 기준 화면. 기록이 없으면 그 화면이 몸무게 없음 모양이다
 */
export function startRecalc(read: BodyProfileReadView, today: string): void {
  const current = read.currentWeight;
  if (read.staleWeight === null || current === null) {
    router.push(recommendationHref("settings", "recalc"));
    return;
  }
  Alert.alert(
    STALE_ALERT_TITLE,
    staleAlertBody(
      formatBodyDate(current.date, today),
      `${formatTenths(current.weightKg)} kg`,
    ),
    [
      {
        text: STALE_ALERT_ADD,
        isPreferred: true,
        onPress: () => router.push(addWeightHref("recalc")),
      },
      {
        text: STALE_ALERT_USE,
        onPress: () => router.push(recommendationHref("settings", "recalc")),
      },
      { text: STALE_ALERT_CANCEL, style: "cancel" },
    ],
  );
}
