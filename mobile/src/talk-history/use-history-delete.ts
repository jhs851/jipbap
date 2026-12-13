import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Alert } from "react-native";
import { OFFLINE } from "../auth/auth-messages";
import { haptic } from "../theme/tokens";
import {
  DELETE_ALL_ALERT,
  DELETE_FAILED,
  DELETE_ONE_ALERT,
  DELETED_ALL,
  DELETED_LOGS,
  DELETED_ONE,
} from "./history-messages";
import {
  CONVERSATION_LIST_QUERY_KEY,
  deleteAllConversations,
  deleteConversation,
} from "./history-requests";

export type HistoryNotice = { kind: "done" | "failure"; text: string };

/**
 * 대화 지우기 (design-v3 46.4): 경고창 → DELETE → 성공이면 목록을 다시 읽고 완료 알림 줄, 실패면 누른 단추 아래 실패 알림 줄.
 * 먼저 지운 것처럼 보이지 않는다(서버 응답 뒤에만). 서버에 닿았는지 모르는 실패(시간 초과·오류)는 조용히 다시 읽는다 (v2 1.17).
 */
export function useHistoryDelete() {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<HistoryNotice | null>(null);
  const working = useRef(false);

  async function run(
    request: () => ReturnType<typeof deleteAllConversations>,
    done: string,
    onDone: (text: string) => void,
  ) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setNotice(null);
    const result = await request();
    working.current = false;
    setBusy(false);
    if (result.kind === "success") {
      haptic.success();
      // 목록만 다시 읽는다. 한 대화 열쇠까지 읽으면 닫히기 전에 "찾지 못함"이 비친다
      await queryClient.invalidateQueries({
        queryKey: CONVERSATION_LIST_QUERY_KEY,
        exact: true,
      });
      onDone(done);
      return;
    }
    haptic.error();
    const offline = result.kind === "unexpected" && result.network === true;
    setNotice({ kind: "failure", text: offline ? OFFLINE : DELETE_FAILED });
    if (!offline) {
      // 목록과 한 대화 모두 (지워졌으면 목록은 그 모양, 한 대화는 찾지 못함, 46.4)
      void queryClient.invalidateQueries({
        queryKey: CONVERSATION_LIST_QUERY_KEY,
      });
    }
  }

  /** 한 대화 (46.3의 "이 대화 지우기"). 성공하면 onDone에 완료 문구 (목록으로 돌아가 그 위에 보인다) */
  function deleteOne(id: number, onDone: (text: string) => void) {
    if (working.current) return;
    Alert.alert(DELETE_ONE_ALERT.title, DELETE_ONE_ALERT.body, [
      { text: DELETE_ONE_ALERT.cancel, style: "cancel" },
      {
        text: DELETE_ONE_ALERT.confirm,
        style: "destructive",
        onPress: () =>
          void run(() => deleteConversation(id), DELETED_ONE, onDone),
      },
    ]);
  }

  /**
   * 모두 (46.2의 "대화 기록 모두 지우기"). count는 지금 목록의 개수, log는 마지막으로 읽은 말로 시키기 기록 상태 (46.4).
   * 대화 0개(빈 기록 46.5)에서 누르면 말로 시키기 기록만 지운 것이라 완료 문구가 다르다
   */
  function deleteAll(
    count: number,
    log: "none" | "agreed" | "outdated",
    onDone: (text: string) => void,
  ) {
    if (working.current) return;
    Alert.alert(DELETE_ALL_ALERT.title, DELETE_ALL_ALERT.body(count, log), [
      { text: DELETE_ALL_ALERT.cancel, style: "cancel" },
      {
        text: DELETE_ALL_ALERT.confirm,
        style: "destructive",
        onPress: () =>
          void run(
            deleteAllConversations,
            count === 0 ? DELETED_LOGS : DELETED_ALL,
            onDone,
          ),
      },
    ]);
  }

  return {
    busy,
    notice,
    clearNotice: () => setNotice(null),
    deleteOne,
    deleteAll,
  };
}
