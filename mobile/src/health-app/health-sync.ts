/**
 * 건강 앱 읽기 → 보내기 한 번 (design-v3 51.4, F3-33 1·4·7번).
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

async function limitedFromOf(
  state: HealthAppState,
  from: Date,
): Promise<string | null> {
  if (state.limitedNoticeShown) return null;
  const allowed = await earliestAllowedDate().catch(() => null);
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
  try {
    if ((await requestStatus()) !== "asked") {
      return { kind: "not_asked", state: EMPTY_HEALTH_APP_STATE };
    }
    const from = startOfKoreaDay(addDays(todayInKorea(now), -FIRST_READ_DAYS));
    const weightFirst = state.anchors.weight === null;
    const fatFirst = state.anchors.fat === null;
    const weight = await readType(BODY_MASS, state.anchors.weight, from);
    const fat = await readType(BODY_FAT, state.anchors.fat, from);
    const days = new Set([...daysOf(weight.samples), ...daysOf(fat.samples)]);
    rows = rowsOf(
      await readWholeDays(BODY_MASS, weight.samples, weightFirst),
      await readWholeDays(BODY_FAT, fat.samples, fatFirst),
      days,
    );
    anchors = { weight: weight.anchor, fat: fat.anchor };
    limitedFrom = await limitedFromOf(state, from);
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
    },
    rows: rows.length,
    saved,
    skipped,
    limitedFrom,
  };
}
