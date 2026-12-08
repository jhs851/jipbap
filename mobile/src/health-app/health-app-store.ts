/**
 * 건강 앱 연결의 기기 값과 "가져오는 중"을 앱 전체가 함께 본다 (design-v3 51.3·51.4).
 * - 읽기·보내기는 한 번에 하나만 돈다. 앱이 앞에 올 때의 저절로 읽기와 단추가 겹치면 도는 것에 붙는다
 * - 화면을 떠나도 끝까지 한다 (51.7). 결과는 기기 값에 남고, 알림 줄은 그 화면이 정한다
 */
import { useSyncExternalStore } from "react";
import {
  EMPTY_HEALTH_APP_STATE,
  type HealthAppState,
  readHealthAppState,
  writeHealthAppState,
} from "./health-app-storage";
import { healthAvailable } from "./health-kit";
import { type HealthSyncResult, syncHealth } from "./health-sync";

type Snapshot = { state: HealthAppState; importing: boolean };

let snapshot: Snapshot | null = null;
let running: Promise<HealthSyncResult> | null = null;
/** 지울 때마다 늘린다: 지우기 전에 시작한 읽기의 결과가 지운 값을 되살리지 않게 */
let generation = 0;
const listeners = new Set<() => void>();

function current(): Snapshot {
  if (snapshot === null) {
    snapshot = { state: readHealthAppState(), importing: false };
  }
  return snapshot;
}

function update(next: Partial<Snapshot>): void {
  snapshot = { ...current(), ...next };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useHealthApp(): Snapshot {
  return useSyncExternalStore(subscribe, current);
}

export function healthAppState(): HealthAppState {
  return current().state;
}

function saveState(state: HealthAppState): void {
  writeHealthAppState(state);
  update({ state });
}

/** 권한 단계를 지났다 (51.4 3번 "시트가 닫히면 healthLinked를 적고") */
export function markHealthLinked(): void {
  saveState({ ...current().state, linked: true });
}

/** 일부 기간 알림 줄을 띄웠다 (51.4 일부 기간, 51.13 fe 1: 띄운 때만 적는다) */
export function markHealthLimitedNoticeShown(): void {
  saveState({ ...current().state, limitedNoticeShown: true });
}

/**
 * 기기 값을 모두 지운다: ① 거두기, 로그아웃, 계정 삭제 (51.5).
 * 연결·시각·읽은 자리·일부 기간 알림 표시와 함께 `healthAllowedFrom`(51.17)도 비운다 — 모두 `EMPTY_HEALTH_APP_STATE`
 */
export function clearHealthApp(): void {
  generation += 1;
  saveState(EMPTY_HEALTH_APP_STATE);
}

/**
 * 앱이 앞에 올 때 저절로 읽는가 (51.4 끝): 연결했고 ①이 유효하고 건강 앱이 있는 기기.
 * 저절로 읽기(HealthForegroundSync)와, 다시 나타날 때 실패 줄을 둘지 정하는 쪽(51.13 fe 3)이 같은 조건을 쓴다
 */
export function quietSyncAllowed(storageAgreed: boolean): boolean {
  return storageAgreed && current().state.linked && healthAvailable();
}

/**
 * 읽고 보낸다. `showProgress`면 그동안 **가져오는 중** (단추로 시작했을 때). 저절로 읽기는 표시 없이.
 * 이미 도는 중이면 그 결과를 함께 받는다.
 */
export function runHealthSync(options: {
  showProgress: boolean;
}): Promise<HealthSyncResult> {
  if (options.showProgress) update({ importing: true });
  if (running === null) {
    const startedAt = generation;
    running = syncHealth(current().state, new Date())
      .then((result) => {
        if (startedAt !== generation) return { kind: "read_failed" } as const;
        if (result.kind === "done" || result.kind === "not_asked") {
          saveState(result.state);
        }
        return result;
      })
      .finally(() => {
        running = null;
        update({ importing: false });
      });
  }
  return running;
}

/** 테스트 사이에 모듈 값을 비운다 */
export function resetHealthAppStoreForTest(): void {
  snapshot = null;
  running = null;
  generation = 0;
  listeners.clear();
}
