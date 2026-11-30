/**
 * AI 잠금 풀기 값(unlockKey)을 아이폰에 두는 곳 (docs/design-v2.md 14.1·14.4, docs/api-v2.md 9.1, F2-23 3·5·6번).
 *
 * - expo-secure-store(iOS Keychain)에 `WHEN_UNLOCKED_THIS_DEVICE_ONLY`로 둔다: 아이폰 잠금이 풀린 동안만 읽히고,
 *   iCloud 키체인·다른 기기로 옮겨 가지 않으며, 다른 앱과 백업 파일의 일반 영역에서 읽을 수 없다 (stack-v2 F.14).
 * - 잠금 코드 자체는 어디에도 두지 않는다. 서버가 준 풀기 값만 둔다 (Q24: 코드가 바뀌기 전까지 그 아이폰에서 풀린 채).
 * - "다시 잠김" 표시(14.4)도 같은 곳에 둔다. 새로 풀 때까지 남는다.
 * - expo-secure-store의 네이티브 부분이 없는 빌드(2026-11-30까지의 빌드)에서는 불러오기만 해도 앱이 멈추므로
 *   있을 때만 불러온다. 없으면 언제나 잠김이고, 저장은 실패한다 ("저장하지 못했습니다").
 */
import { nativeAvailability } from "../ui/native-availability";

type SecureStoreModule = typeof import("expo-secure-store");

const UNLOCK_KEY = "ai-lock.unlock-key";
const RELOCKED_KEY = "ai-lock.relocked";

function secureStore(): SecureStoreModule | null {
  if (!nativeAvailability.secureStore) return null;
  return require("expo-secure-store") as SecureStoreModule;
}

function options(store: SecureStoreModule) {
  return { keychainAccessible: store.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
}

export type StoredAiLock = {
  /** 잠금 풀기 값. 없으면 잠김 */
  unlockKey: string | null;
  /** 코드가 바뀌어 다시 잠겼다는 표시 (14.4). 새로 풀면 지운다 */
  relocked: boolean;
};

/**
 * Maestro용 풀림 값 (보안 저장소가 없는 시뮬레이터 빌드에서만 쓴다). 시뮬레이터용 JS 번들을 만들 때만
 * `EXPO_PUBLIC_E2E_UNLOCK_KEY`(E2E 서버의 시험 코드로 계산한 값, mobile/README Maestro 절)를 넣는다.
 * EAS 빌드(eas.json)에는 이 값이 없고, 보안 저장소가 있는 빌드는 이 값을 보지 않는다.
 */
function e2eUnlockKey(): string | null {
  const value = process.env.EXPO_PUBLIC_E2E_UNLOCK_KEY;
  return typeof value === "string" && value !== "" ? value : null;
}

/** 앱이 뜰 때 동기로 읽는다 (첫 그림부터 잠김·풀림이 맞게, 14.5 "뼈대가 없다"). 읽지 못하면 잠김이다. */
export function readStoredAiLock(): StoredAiLock {
  const store = secureStore();
  if (store === null) return { unlockKey: e2eUnlockKey(), relocked: false };
  try {
    const unlockKey: unknown = store.getItem(UNLOCK_KEY, options(store));
    const relocked = store.getItem(RELOCKED_KEY, options(store)) === "1";
    return {
      unlockKey:
        typeof unlockKey === "string" && unlockKey !== "" ? unlockKey : null,
      relocked,
    };
  } catch {
    return { unlockKey: null, relocked: false };
  }
}

/** 풀기 값을 둔다. 둘 수 없으면 false (화면은 저장 실패 문구). */
export function storeUnlockKey(unlockKey: string): boolean {
  const store = secureStore();
  if (store === null) return false;
  try {
    store.setItem(UNLOCK_KEY, unlockKey, options(store));
  } catch {
    return false;
  }
  store.deleteItemAsync(RELOCKED_KEY, options(store)).catch(() => {});
  return true;
}

/** 다시 잠김: 풀기 값을 지우고 "다시 잠김"을 기억한다 (14.4). */
export function forgetUnlockKey(): void {
  const store = secureStore();
  if (store === null) return;
  try {
    store.setItem(RELOCKED_KEY, "1", options(store));
  } catch {
    // 표시를 못 남겨도 잠김은 아래에서 지켜진다
  }
  store.deleteItemAsync(UNLOCK_KEY, options(store)).catch(() => {});
}
