import { createContext, use } from "react";

export type AiLockValue = {
  /** 이 아이폰의 잠금 풀기 값. 없으면 잠김 (14.1) */
  unlockKey: string | null;
  /** 코드가 바뀌어 다시 잠겼다 (14.4). 새로 풀 때까지 참 */
  relocked: boolean;
  /** 잠금을 풀었다: 값을 아이폰에 둔다. 둘 수 없으면 false이고 잠긴 채다 */
  unlocked: (unlockKey: string) => boolean;
  /** 서버가 이 값을 받지 않는다 (403 ai_locked, 상태 읽기 unlocked: false): 값을 지우고 다시 잠김 (14.4) */
  relock: () => void;
  /** 잠긴 막대의 "설정으로 가기" (14.2): 설정의 코드 칸에 커서를 놓아 달라는 부탁이 있는가 */
  codeFocusPending: boolean;
  requestCodeFocus: () => void;
  /** 부탁을 들어줬다 */
  takeCodeFocus: () => void;
};

export const AiLockContext = createContext<AiLockValue | null>(null);

export function useAiLock(): AiLockValue {
  const value = use(AiLockContext);
  if (value === null) throw new Error("AiLockProvider 안에서만 쓴다.");
  return value;
}
