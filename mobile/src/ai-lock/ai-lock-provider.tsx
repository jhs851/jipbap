import { type ReactNode, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { AiLockContext, type AiLockValue } from "./ai-lock-context";
import { readAiLockStatus } from "./ai-lock-requests";
import {
  forgetUnlockKey,
  readStoredAiLock,
  type StoredAiLock,
  storeUnlockKey,
} from "./ai-lock-storage";

/**
 * AI 잠금 상태 (docs/design-v2.md 14장, F2-23). 대화 막대(모든 탭)와 설정의 AI 잠금 묶음이 함께 쓴다.
 *
 * - 처음 값은 아이폰에 둔 풀기 값으로 바로 정한다 (뼈대 없음, 14.5).
 * - 앱이 뜰 때와 다시 앞으로 나올 때, 풀기 값이 있으면 `GET /api/ai-lock/status`를 읽는다.
 *   `unlocked: false`면 값을 지우고 "다시 잠김"이 된다 (14.4, Q26). 읽기에 실패하면 지금 상태를 그대로 둔다.
 */
export function AiLockProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState<StoredAiLock>(readStoredAiLock);
  const [codeFocusPending, setCodeFocusPending] = useState(false);
  const keyRef = useRef(stored.unlockKey);
  keyRef.current = stored.unlockKey;

  function relock() {
    forgetUnlockKey();
    setStored({ unlockKey: null, relocked: true });
  }
  const relockRef = useRef(relock);
  relockRef.current = relock;

  useEffect(() => {
    async function check() {
      const unlockKey = keyRef.current;
      if (unlockKey === null) return;
      const result = await readAiLockStatus(unlockKey);
      // 읽는 사이에 새로 풀었거나 이미 잠겼으면 그 값을 따른다
      if (keyRef.current !== unlockKey) return;
      if (result.kind === "success" && !result.body.unlocked) {
        relockRef.current();
      }
    }
    check();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    return () => subscription.remove();
  }, []);

  const value: AiLockValue = {
    unlockKey: stored.unlockKey,
    relocked: stored.relocked,
    unlocked: (unlockKey) => {
      if (!storeUnlockKey(unlockKey)) return false;
      setStored({ unlockKey, relocked: false });
      return true;
    },
    relock,
    codeFocusPending,
    requestCodeFocus: () => setCodeFocusPending(true),
    takeCodeFocus: () => setCodeFocusPending(false),
  };

  return <AiLockContext value={value}>{children}</AiLockContext>;
}
