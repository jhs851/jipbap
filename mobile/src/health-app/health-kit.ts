/**
 * 건강 앱(HealthKit) 읽기의 얇은 겉 (design-v3 51장, v3-research-fe 1·6장). 라이브러리를 부르는 곳은 이 파일 하나다.
 * - 읽기 셋(몸무게·체지방률·키)만 묻는다. 쓰기는 묻지 않는다 (51.1, 323행 "건강 앱은 읽기만")
 * - 네이티브 부분이 없는 빌드에서는 `available()`이 false라 묶음이 보이지 않는다 (51.2와 같은 모양)
 * - 권한을 묻기 전에는 읽지 않는다 (R-3 3장). 읽는 쪽(health-sync)이 `requestStatus()`로 먼저 확인한다
 */
import type * as HealthKitModule from "@kingstinct/react-native-healthkit";

type HealthKit = typeof HealthKitModule;

export const BODY_MASS = "HKQuantityTypeIdentifierBodyMass";
export const BODY_FAT = "HKQuantityTypeIdentifierBodyFatPercentage";
const HEIGHT = "HKQuantityTypeIdentifierHeight";

export type RecordType = typeof BODY_MASS | typeof BODY_FAT;

const READ_TYPES = [BODY_MASS, BODY_FAT, HEIGHT] as const;
const AUTH_REQUEST = { toRead: READ_TYPES } as const;

/** 값 하나 (몸무게 kg, 체지방률 0~1 비율, 키 cm) */
export type HealthSample = { value: number; at: Date };

function load(): HealthKit | null {
  try {
    // 네이티브 부분이 없는 빌드에서 바로 불러오면 앱 시작 때 멈춘다. 처음 쓸 때 불러온다
    return require("@kingstinct/react-native-healthkit") as HealthKit;
  } catch {
    return null;
  }
}

let module: HealthKit | null | undefined;

function healthKit(): HealthKit | null {
  if (module === undefined) module = load();
  return module;
}

/** 이 기기에 건강 앱이 있는가 (아이패드 등은 false, F3-32 2번) */
export function healthAvailable(): boolean {
  const kit = healthKit();
  if (kit === null) return false;
  try {
    return kit.isHealthDataAvailable();
  } catch {
    return false;
  }
}

/**
 * 이 기기에서 권한 시트를 이미 지났는가. iOS는 읽기 허용·거절을 알려 주지 않는다(51.3) — 물었는지만 안다.
 * - `asked`: 시트를 지남(허용이든 거절이든). 읽어도 앱이 멈추지 않는다
 * - `not_asked`: 아직 안 물음 (앱을 지웠다 다시 깔았거나, 다른 기기의 백업에서 기기 값이 돌아온 경우 포함)
 */
export async function requestStatus(): Promise<"asked" | "not_asked"> {
  const kit = healthKit();
  if (kit === null) return "not_asked";
  const status = await kit.getRequestStatusForAuthorization(AUTH_REQUEST);
  return status === kit.AuthorizationRequestStatus.unnecessary
    ? "asked"
    : "not_asked";
}

/** 권한 시트를 부른다. iOS가 이 앱에 처음 한 번만 띄우고, 이미 물었으면 바로 돌아온다 (51.4 2번) */
export async function askReadPermission(): Promise<void> {
  const kit = healthKit();
  if (kit === null) throw new Error("건강 앱 모듈이 없다");
  await kit.requestAuthorization(AUTH_REQUEST);
}

const UNIT = {
  [BODY_MASS]: "kg",
  // HealthKit의 퍼센트 단위는 0~1 비율로 온다. %로 바꾸는 것은 health-rows가 한다
  [BODY_FAT]: "%",
} as const;

function samplesOf(
  samples: readonly { quantity: number; startDate: Date }[],
): HealthSample[] {
  return samples.map((sample) => ({
    value: sample.quantity,
    at: new Date(sample.startDate),
  }));
}

/**
 * 마지막으로 읽은 뒤 건강 앱에 새로 들어온 값 (anchor가 없으면 `from` 뒤의 값 전부).
 * 기록한 날짜가 아니라 건강 앱에 들어온 순서로 센다 — 체중계 앱이 늦게 옮긴 지난 날짜 값도 놓치지 않는다.
 */
export async function readNewSamples(
  type: RecordType,
  anchor: string | null,
  from: Date,
): Promise<{ samples: HealthSample[]; anchor: string }> {
  const kit = healthKit();
  if (kit === null) throw new Error("건강 앱 모듈이 없다");
  const result = await kit.queryQuantitySamplesWithAnchor(type, {
    limit: 0,
    unit: UNIT[type],
    filter: { date: { startDate: from } },
    ...(anchor === null ? {} : { anchor }),
  });
  return { samples: samplesOf(result.samples), anchor: result.newAnchor };
}

/** `from` ~ 지금의 값 전부 (그날 마지막 값을 고르려고 그날들을 다시 읽는다) */
export async function readSamplesSince(
  type: RecordType,
  from: Date,
): Promise<HealthSample[]> {
  const kit = healthKit();
  if (kit === null) throw new Error("건강 앱 모듈이 없다");
  const samples = await kit.queryQuantitySamples(type, {
    limit: 0,
    unit: UNIT[type],
    filter: { date: { startDate: from } },
  });
  return samplesOf(samples);
}

/** 가장 최근 키 (cm). 없으면 null (51.6) */
export async function readLatestHeight(): Promise<HealthSample | null> {
  const kit = healthKit();
  if (kit === null) return null;
  const samples = await kit.queryQuantitySamples(HEIGHT, {
    limit: 1,
    ascending: false,
    unit: "cm",
  });
  const [latest] = samplesOf(samples);
  return latest ?? null;
}

/**
 * 일부 기간만 허용했을 때 허용된 가장 이른 날짜 (51.4·51.17). 항목이 없으면 null: 전체 기간·읽기 거절(앱은 둘을 구분할 수 없다),
 * iOS 27 미만(라이브러리가 빈 값을 돌려준다), Xcode 27보다 옛 SDK로 만든 빌드.
 * **오류는 던진다** — 부른 쪽이 "모름"으로 다룬다. null로 바꾸면 넓힘으로 잘못 알아차린다 (51.17 3번)
 */
export async function earliestAllowedDate(): Promise<Date | null> {
  const kit = healthKit();
  if (kit === null) return null;
  const dates = await kit.getEarliestAuthorizedSampleDates([BODY_MASS]);
  const date = dates[BODY_MASS];
  return date === undefined ? null : new Date(date);
}
