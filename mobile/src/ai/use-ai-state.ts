import { useAuth } from "../auth/auth-context";
import { type AiState, aiStateOf } from "./ai-state";

/** 마지막으로 읽은 `/api/me`로 정한 내 AI 상태 (14.2). 그사이 바뀐 것은 서버의 거절(14.6)로 알고 /api/me를 다시 읽는다 */
export function useAiState(): AiState {
  const { session } = useAuth();
  return aiStateOf(session.kind === "signed-in" ? session.me : null);
}
