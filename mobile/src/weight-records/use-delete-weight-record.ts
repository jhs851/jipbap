import { useState } from "react";
import { Alert } from "react-native";
import type { WeightRecordView } from "../../../domain/body-profile.ts";
import { healthAppState } from "../health-app/health-app-store";
import { haptic } from "../theme/tokens";
import { deleteAlertBody } from "./weight-record-format";
import {
  DELETE_CANCEL,
  DELETE_CONFIRM,
  DELETE_FAILED,
  DELETE_TITLE,
  DELETED,
} from "./weight-record-messages";
import { setWeightRecordNotice } from "./weight-record-notice";
import { deleteWeightRecord } from "./weight-record-requests";

type UseDeleteWeightRecordOptions = {
  /** 마지막으로 읽은 최신순 목록 (경고창 본문의 다음 지금 몸무게·마지막 줄) */
  records: readonly WeightRecordView[];
  today: string;
  /** 지운 뒤: 부르는 쪽이 다시 읽고 화면을 떠난다 */
  onDeleted: () => void;
};

/**
 * 몸무게 기록 지우기 (docs/design-v3/19-weight-records.md 49.3 "지우기"): 경고창 → `DELETE /api/weight-records/{date}`.
 * ①을 보지 않는다 (다시 동의 전이어도 지울 수 있다). 성공하면 돌아간 화면의 완료 알림 줄 **몸무게 기록을 지웠습니다.**와
 * 진동 success, 실패하면 이 화면의 실패 문구와 진동 error (줄은 그대로).
 */
export function useDeleteWeightRecord({
  records,
  today,
  onDeleted,
}: UseDeleteWeightRecordOptions) {
  const [deleting, setDeleting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function run(record: WeightRecordView) {
    setDeleting(true);
    const ok = await deleteWeightRecord(record.date);
    setDeleting(false);
    if (!ok) {
      setFailure(DELETE_FAILED);
      haptic.error();
      return;
    }
    setWeightRecordNotice(DELETED);
    haptic.success();
    onDeleted();
  }

  function confirm(record: WeightRecordView) {
    if (deleting) return;
    setFailure(null);
    const body = deleteAlertBody(
      record,
      records,
      today,
      healthAppState().linked,
    );
    Alert.alert(DELETE_TITLE, body, [
      { text: DELETE_CANCEL, style: "cancel" },
      {
        text: DELETE_CONFIRM,
        style: "destructive",
        onPress: () => void run(record),
      },
    ]);
  }

  return {
    deleting,
    failure,
    clearFailure: () => setFailure(null),
    confirm,
  };
}
