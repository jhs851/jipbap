/**
 * 건강 앱 읽기 → 보내기 한 번 (design-v3 51.4, F3-33 1·4·7번).
 * 0. 기간을 넓혔으면 읽은 자리를 버린다: 허용된 가장 이른 날짜가 앞당겨지거나 없어졌으면 두 자리를 버리고 365일을 다시 읽는다 (51.17)
 * 1. 이 기기에서 권한 시트를 지났는지 본다. 안 지났으면 읽지 않고(읽으면 앱이 멈춘다, R-3 3장) 기기 값을 지운다
 * 2. 몸무게·체지방률의 새 값을 읽는다 (읽은 자리가 없으면 최근 365일 전부)
 * 3. 새 값이 들어온 날은 그날 값을 다시 읽어 그날 마지막 값 하나를 고른다 (늦게 들어온 아침 값이 저녁 값을 덮지 않게)
 * 4. 400줄씩 보낸다. 모두 보낸 뒤에만 읽은 자리를 옮긴다 — 못 보낸 값은 다음에 다시 읽힌다
 */
import { addDays } from "../../../domain/date.ts";
import { todayInKorea } from "../../../domain/today.ts";
import { sendHealthRows } from "./health-app-requests";
import type { HealthAppState } from "./health-app-storage";
import { EMPTY_HEALTH_APP_STATE } from "./health-app-storage";
import {
  BODY_FAT,
  BODY_MASS,
  earliestAllowedDate,
  type HealthSample,
  type RecordType,
  readNewSamples,
  readSamplesSince,
  requestStatus,
} from "./health-kit";
import { chunksOf, daysOf, rowsOf } from "./health-rows";

/** 처음 연결에서 읽는 기간 (F3-33 1번) */
export const FIRST_READ_DAYS = 365;

export type HealthSyncResult =
  /** 이 기기에서 권한을 묻지 않았다. 기기 값을 지웠다 */
  | { kind: "not_asked"; state: HealthAppState }
  | { kind: "read_failed" }
  | { kind: "send_failed" }
  | { kind: "consent_required" }
  | {
      kind: "done";
      state: HealthAppState;
      /** 보낸 줄 수 (0이면 읽은 값이 없음) */
      rows: number;
      saved: number;
      skipped: number;
      /**
       * 일부 기간만 허용돼 읽기가 잘렸으면 허용된 첫 날 (한국 날짜). 알림을 아직 보이지 않았을 때만.
       * 알림을 실제로 띄운 쪽이 `markHealthLimitedNoticeShown`으로 적는다 (51.13 fe 1)
       */
      limitedFrom: string | null;
      /** 기간을 넓힌 것을 알아차려 읽은 자리를 버리고 365일을 다시 읽었다 (51.17) */
      widened: boolean;
    };

/** 한국 날짜 `date`의 0시 */
function startOfKoreaDay(date: string): Date {
  return new Date(`${date}T00:00:00+09:00`);
}

type TypeRead = { samples: HealthSample[]; anchor: string | null };

async function readType(
  type: RecordType,
  anchor: string | null,
  from: Date,
): Promise<TypeRead> {
  const read = await readNewSamples(type, anchor, from);
  // 값이 하나도 없으면 읽은 자리를 두지 않는다: 읽기 허용이 꺼져 있던 때의 자리를 두면,
  // 나중에 허용을 켜도 그 전 기록이 "새 값"이 아니라 영영 읽히지 않는다 (51.4 아이폰 설정 열기 뒤 다시 읽기)
  if (read.samples.length === 0) return { samples: [], anchor };
  return read;
}

/** 새 값이 들어온 날들의 그날 값 전부 (그날 마지막 값을 고르려고) */
async function readWholeDays(
  type: RecordType,
  fresh: readonly HealthSample[],
  firstRead: boolean,
): Promise<HealthSample[]> {
  // 처음 읽기는 이미 기간 전부를 읽었다
  if (firstRead || fresh.length === 0) return [...fresh];
  const earliest = [...daysOf(fresh)].sort()[0] as string;
  return readSamplesSince(type, startOfKoreaDay(earliest));
}

/** 이번 읽기의 허용된 가장 이른 날짜. 받다가 오류면 "모름" (51.17 3번: null과 다르다) */
type AllowedRead = { known: true; date: Date | null } | { known: false };

async function readAllowed(): Promise<AllowedRead> {
  try {
    return { known: true, date: await earliestAllowedDate() };
  } catch {
    return { known: false };
  }
}

/**
 * 기간을 넓혔는가 (51.17 1번 표). 한국 날짜로 비교한다(같은 날 안의 시각 차이는 넓힘이 아니다).
 * 지난 값이 없으면 아무것도 하지 않고, 지난 값이 날짜였는데 이번에 없으면(전체 기간) 넓힘이다
 */
function widenedOf(previous: string | null, now: string | null): boolean {
  if (previous === null) return false;
  return now === null || now < previous;
}

function limitedFromOf(
  state: HealthAppState,
  allowed: Date | null,
  from: Date,
): string | null {
  if (state.limitedNoticeShown) return null;
  if (allowed === null || allowed.getTime() <= from.getTime()) return null;
  return todayInKorea(allowed);
}

/**
 * `healthLastNewAt` (51.3 표): 새 줄이 오면 그 시각. 아직 없을 때는 서버에 이미 있던 줄(`unchanged`)만 와도 적는다 —
 * 로그아웃 뒤 다시 로그인하거나 앱을 다시 설치하고 연결하면 기록이 서버에 다 있어 새 줄이 0이다 (51.13 fe 2)
 */
function lastNewAtOf(
  state: HealthAppState,
  now: Date,
  saved: number,
  unchanged: number,
): string | null {
  if (saved > 0) return now.toISOString();
  if (state.lastNewAt === null && unchanged > 0) return now.toISOString();
  return state.lastNewAt;
}

export async function syncHealth(
  state: HealthAppState,
  now: Date,
): Promise<HealthSyncResult> {
  let rows: ReturnType<typeof rowsOf>;
  let anchors: HealthAppState["anchors"];
  let limitedFrom: string | null = null;
  let allowedFrom: string | null;
  let widened: boolean;
  try {
    if ((await requestStatus()) !== "asked") {
      return { kind: "not_asked", state: EMPTY_HEALTH_APP_STATE };
    }
    const from = startOfKoreaDay(addDays(todayInKorea(now), -FIRST_READ_DAYS));
    // 날짜는 읽기 한 번에 한 번만 받는다. 모르면 넓힘으로 보지 않고 지난 값을 그대로 둔다 (51.17 1·2번)
    const allowed = await readAllowed();
    allowedFrom = allowed.known
      ? allowed.date === null
        ? null
        : todayInKorea(allowed.date)
      : state.allowedFrom;
    widened = allowed.known && widenedOf(state.allowedFrom, allowedFrom);
    const kept = widened ? { weight: null, fat: null } : state.anchors;
    const weightFirst = kept.weight === null;
    const fatFirst = kept.fat === null;
    const weight = await readType(BODY_MASS, kept.weight, from);
    const fat = await readType(BODY_FAT, kept.fat, from);
    const days = new Set([...daysOf(weight.samples), ...daysOf(fat.samples)]);
    rows = rowsOf(
      await readWholeDays(BODY_MASS, weight.samples, weightFirst),
      await readWholeDays(BODY_FAT, fat.samples, fatFirst),
      days,
    );
    anchors = { weight: weight.anchor, fat: fat.anchor };
    limitedFrom = allowed.known
      ? limitedFromOf(state, allowed.date, from)
      : null;
  } catch {
    return { kind: "read_failed" };
  }

  let saved = 0;
  let unchanged = 0;
  let skipped = 0;
  for (const chunk of chunksOf(rows)) {
    const sent = await sendHealthRows(chunk);
    if (sent.kind === "consent_required") return { kind: "consent_required" };
    if (sent.kind === "failed") return { kind: "send_failed" };
    saved += sent.saved;
    unchanged += sent.unchanged;
    skipped += sent.skipped;
  }

  return {
    kind: "done",
    state: {
      linked: true,
      lastNewAt: lastNewAtOf(state, now, saved, unchanged),
      anchors,
      limitedNoticeShown: state.limitedNoticeShown,
      // 읽은 자리와 같은 때 적는다: 읽기·보내기 실패면 둘 다 옮기지 않아 다음 읽기가 다시 넓힘을 알아차린다 (51.17 1번)
      allowedFrom,
    },
    rows: rows.length,
    saved,
    skipped,
    limitedFrom,
    widened,
  };
}
