/**
 * 건강 앱 연결의 기기 값 (design-v3 51.3 "앱이 기억하는 값"). 이 아이폰에만 두고 서버에 두지 않는다.
 *
 * **건강 앱의 값(몸무게·체지방률·키)은 여기에 두지 않는다** (앱 심사 지침 5.1.3(ii) "개인 건강 정보를 iCloud에 저장하지 않는다",
 * v3-research-fe 6장 6번). 문서 폴더는 iCloud 백업에 들어가므로, 여기에는 시각·표시·읽은 자리(anchor)만 둔다.
 * - 51.3의 `healthReadUntil`(마지막으로 읽은 때)은 HealthKit의 anchor로 둔다: 기록 날짜가 아니라 건강 앱에 들어온 순서라
 *   체중계 앱이 늦게 옮긴 지난 날짜 값도 놓치지 않는다. 값이 아니라 건강 앱 데이터베이스의 읽은 자리다
 * - 51.3의 "보내지 못한 줄"은 값으로 두지 않는다: 보내기가 끝나야 anchor를 옮기므로, 못 보낸 값은 다음 읽기에서 다시 읽힌다 (F3-33 7번)
 * - 다른 아이폰으로 백업이 돌아와도, 그 아이폰에서 권한을 묻기 전에는 읽지 않는다 (health-sync가 먼저 확인하고 지운다)
 * - 51.3의 `healthAllowedFrom`은 건강 앱의 값이 아니라 **권한의 날짜**다(허용된 가장 이른 날짜). 기간을 넓혔는지 알아차리는 데만 쓴다 (51.17)
 */
import { File, Paths } from "expo-file-system";

export type HealthAppState = {
  /** **건강 앱에서 가져오기**로 권한 단계를 지나고 첫 읽기를 한 적이 있음 (`healthLinked`) */
  linked: boolean;
  /** 새 줄(saved ≥ 1)을 마지막으로 보낸 시각, ISO (`healthLastNewAt`) */
  lastNewAt: string | null;
  /** 몸무게·체지방률의 읽은 자리. 없으면 다음 읽기는 최근 365일 전부 */
  anchors: { weight: string | null; fat: string | null };
  /** 일부 기간 알림을 한 번 보였음 (`healthLimitedNoticeShown`) */
  limitedNoticeShown: boolean;
  /**
   * 지난 읽기 때 건강 앱이 알려 준 몸무게의 허용된 가장 이른 날짜, 한국 날짜 (`healthAllowedFrom`, 51.17).
   * 일부 기간이 아니거나(전체 기간·읽기 거절) iOS 27 미만이면 null
   */
  allowedFrom: string | null;
};

export const EMPTY_HEALTH_APP_STATE: HealthAppState = {
  linked: false,
  lastNewAt: null,
  anchors: { weight: null, fat: null },
  limitedNoticeShown: false,
  allowedFrom: null,
};

const FILE_NAME = "health-app.json";

function storageFile(): File {
  return new File(Paths.document, FILE_NAME);
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function stateOf(value: unknown): HealthAppState {
  if (typeof value !== "object" || value === null) {
    return EMPTY_HEALTH_APP_STATE;
  }
  const record = value as Record<string, unknown>;
  const anchors =
    typeof record.anchors === "object" && record.anchors !== null
      ? (record.anchors as Record<string, unknown>)
      : {};
  return {
    linked: record.linked === true,
    lastNewAt: textOrNull(record.lastNewAt),
    anchors: {
      weight: textOrNull(anchors.weight),
      fat: textOrNull(anchors.fat),
    },
    limitedNoticeShown: record.limitedNoticeShown === true,
    // 이 값을 두기 전에 연결한 기기는 없음 → null (첫 읽기에서 적기만 한다, 51.17 1번)
    allowedFrom: textOrNull(record.allowedFrom),
  };
}

/** 기억한 값. 없거나 읽을 수 없으면 빈 값 (아직 연결 안 함) */
export function readHealthAppState(): HealthAppState {
  try {
    const file = storageFile();
    if (!file.exists) return EMPTY_HEALTH_APP_STATE;
    return stateOf(JSON.parse(file.textSync()));
  } catch {
    return EMPTY_HEALTH_APP_STATE;
  }
}

/** 기억한다. 실패하면 다음 읽기가 처음부터 다시 읽을 뿐이다 (같은 날 줄은 서버에서 늘지 않는다, B3-46 1번) */
export function writeHealthAppState(state: HealthAppState): void {
  try {
    const file = storageFile();
    if (!file.exists) file.create();
    file.writeSync(JSON.stringify(state));
  } catch {
    // 위 설명대로 다음 읽기에 영향이 없다
  }
}
