/**
 * 로그인 세션 값을 두는 곳 (docs/v3-auth-design.md 1.4, F3-01 2번).
 *
 * - iOS Keychain(expo-secure-store)에 `WHEN_UNLOCKED_THIS_DEVICE_ONLY`로 둔다: 아이폰 잠금이 풀린 동안만 읽히고,
 *   iCloud 키체인·다른 기기로 옮겨 가지 않으며, 다른 앱과 백업 파일의 일반 영역에서 읽을 수 없다 (v2 AI 잠금 값과 같은 기준, stack-v2 F.14).
 * - 보안 저장소의 네이티브 부분이 없는 빌드(2026-11-30 시뮬레이터 빌드 등)에서는 앱 메모리에만 둔다.
 *   그 빌드에서는 앱을 완전히 닫으면 로그아웃된다 (Maestro 흐름용. 개발용·운영 빌드에는 늘 보안 저장소가 있다).
 * - Better Auth Expo 플러그인(`expoClient`)이 이 그릇에 세션 쿠키와 세션 캐시를 읽고 쓴다. 키 이름은 `jipbap_cookie` 등이다.
 */
import { nativeAvailability } from "../ui/native-availability";

type SecureStoreModule = typeof import("expo-secure-store");

export type SessionStorage = {
  getItem(key: string): string | null;
  getItemAsync(key: string): Promise<string | null>;
  setItem(key: string, value: string): void;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
};

/** expoClient의 storagePrefix. 지울 때도 같은 이름을 쓴다 */
export const SESSION_STORAGE_PREFIX = "jipbap";

/** expoClient가 쓰는 키 (라이브러리: `${prefix}_cookie`, `${prefix}_session_data`) */
export const SESSION_STORAGE_KEYS = [
  `${SESSION_STORAGE_PREFIX}_cookie`,
  `${SESSION_STORAGE_PREFIX}_session_data`,
] as const;

function keychainStorage(store: SecureStoreModule): SessionStorage {
  const options = { keychainAccessible: store.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
  return {
    getItem: (key) => store.getItem(key, options),
    getItemAsync: (key) => store.getItemAsync(key, options),
    setItem: (key, value) => store.setItem(key, value, options),
    setItemAsync: (key, value) => store.setItemAsync(key, value, options),
    deleteItemAsync: (key) => store.deleteItemAsync(key, options),
  };
}

function memoryStorage(): SessionStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    getItemAsync: async (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    setItemAsync: async (key, value) => {
      values.set(key, value);
    },
    deleteItemAsync: async (key) => {
      values.delete(key);
    },
  };
}

export const sessionStorage: SessionStorage = nativeAvailability.secureStore
  ? keychainStorage(require("expo-secure-store") as SecureStoreModule)
  : memoryStorage();

/** 이 기기의 세션 값을 모두 지운다 (로그아웃, 로그인 끝남). 실패해도 넘어간다 */
export async function clearSessionStorage(): Promise<void> {
  for (const key of SESSION_STORAGE_KEYS) {
    try {
      await sessionStorage.deleteItemAsync(key);
    } catch {
      // 다음 로그인 때 새 값으로 덮인다
    }
  }
}
