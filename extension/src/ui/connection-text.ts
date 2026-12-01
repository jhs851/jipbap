/**
 * 연결 칸 위 알림의 글 (design-v3 35.4·35.5). 판과 작은 창이 같이 쓴다.
 */
import type { ConnectionNotice, ConnectionState } from "../messages.ts";

export function connectionNoticeContent(notice: ConnectionNotice): {
  tone: "ok" | "warn";
  text: string;
} {
  switch (notice) {
    case "ended":
      return {
        tone: "warn",
        text: "연결이 끝났습니다. 확장에서 연결을 끊었거나, 90일 동안 쓰지 않았거나, 임시 비밀번호를 받았거나, 계정을 지웠거나, 쿠팡 자동 담기가 꺼지면 끝납니다. 앱에서 새 코드를 받아 다시 연결해 주세요.",
      };
    case "unpaired":
      return { tone: "ok", text: "이 PC에서 연결을 끊었습니다." };
    case "unpaired-unreported":
      return {
        tone: "warn",
        text: "이 PC에서는 연결을 지웠지만 서버에 알리지 못했습니다. 그 연결은 90일 동안 쓰지 않으면 끝납니다.",
      };
  }
}

/** 판이 접혀 있을 때 손잡이 옆 말풍선 (35.4: 끝남만) */
export const CONNECTION_ENDED_BUBBLE =
  "연결이 끝났습니다. 앱에서 새 코드를 받아 다시 연결해 주세요.";

const NOTICES: readonly unknown[] = [
  "ended",
  "unpaired",
  "unpaired-unreported",
];

/** 서비스 워커의 답. 모양이 틀리거나 답이 없으면 null (모름) */
export function asConnectionState(value: unknown): ConnectionState | null {
  if (
    typeof value === "object" &&
    value !== null &&
    "connected" in value &&
    typeof value.connected === "boolean" &&
    "notice" in value &&
    (value.notice === null || NOTICES.includes(value.notice))
  ) {
    return value as ConnectionState;
  }
  return null;
}
