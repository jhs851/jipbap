/**
 * expo-secure-store의 대역 (테스트에서 jest.mock 팩토리가 require한다). 값은 테스트마다 비운다.
 * 받은 옵션도 남겨 Keychain 접근 등급(WHEN_UNLOCKED_THIS_DEVICE_ONLY)을 확인한다.
 */
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 6;

export const secureStoreState = {
  values: new Map<string, string>(),
  /** true면 쓰기가 실패한다 */
  failWrites: false,
  options: [] as unknown[],
};

export function resetSecureStore(): void {
  secureStoreState.values.clear();
  secureStoreState.failWrites = false;
  secureStoreState.options = [];
}

export function getItem(key: string, options?: unknown): string | null {
  secureStoreState.options.push(options);
  return secureStoreState.values.get(key) ?? null;
}

export function setItem(key: string, value: string, options?: unknown): void {
  secureStoreState.options.push(options);
  if (secureStoreState.failWrites) throw new Error("Keychain 쓰기 실패");
  secureStoreState.values.set(key, value);
}

export async function deleteItemAsync(key: string): Promise<void> {
  secureStoreState.values.delete(key);
}
