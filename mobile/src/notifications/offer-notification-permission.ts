/**
 * 확정에 성공한 직후 알림 권한 앞 경고창 (docs/design-v2.md 11.4, F2-17 1번).
 * iOS 권한이 "아직 묻지 않음"이고 전에 **나중에**를 고르지 않았을 때만 뜬다. 앱을 처음 열 때는 묻지 않는다.
 * **알림 받기**를 누르면 iOS 권한 창, **나중에**를 누르면 기억하고 다시 저절로 묻지 않는다.
 * 확정 완료 알림 줄과 진동이 나온 뒤에 부른다 (use-week-actions.ts).
 */
import { Alert } from "react-native";
import { enableNotifications } from "./enable-notifications";
import { refreshNotificationPermission } from "./notification-permission";
import {
  readPromptDeclined,
  writePromptDeclined,
} from "./permission-prompt-storage";

export const PERMISSION_PROMPT = {
  title: "알림을 받을까요?",
  body: "일요일 오후 4시에 다음 주 식단 초안을, 점심·저녁 뒤에 평가 요청을 알려 드립니다. 평가 요청 시각은 설정에서 바꾸거나 끌 수 있습니다.",
  later: "나중에",
  accept: "알림 받기",
} as const;

export async function offerNotificationPermission(): Promise<void> {
  if (readPromptDeclined()) return;
  if ((await refreshNotificationPermission()) !== "undetermined") return;
  Alert.alert(PERMISSION_PROMPT.title, PERMISSION_PROMPT.body, [
    {
      text: PERMISSION_PROMPT.later,
      style: "cancel",
      onPress: writePromptDeclined,
    },
    {
      text: PERMISSION_PROMPT.accept,
      onPress: () => {
        enableNotifications();
      },
    },
  ]);
}
