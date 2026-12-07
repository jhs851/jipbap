import { usePreventRemove } from "expo-router";
import { Alert } from "react-native";
import {
  STOP_BODY,
  STOP_BODY_LINES,
  STOP_CONFIRM,
  STOP_KEEP,
  STOP_TITLE,
} from "./conversation-messages";

type StopTalkGuardOptions = {
  /** 이어 말할 수 있는 대화이고 적용 중이 아님 (design-v3 45.8 "언제 묻나") */
  active: boolean;
  /** 마지막 응답에 할 일 줄이 있음: 본문에 "보이는 할 일은 적용되지 않습니다." */
  hasLines: boolean;
};

/**
 * 대화 중 시트를 닫으려 하면 그만둘지 묻는다 (design-v3 45.8): 닫기 `xmark`, 적용 부분의 **취소**, 아래로 쓸어 닫기.
 * 화면 쌓임에서 시트가 빠지는 것을 막고(usePreventRemove), iOS 시트의 쓸어 닫기 시도도 같은 길로 받는다
 * (react-native-screens preventNativeDismiss → onNativeDismissCancelled → 막힌 pop, Apple isModalInPresentation과 같은 방식).
 * **그만두기**면 막았던 닫기를 그대로 한다. 서버에 대화를 끝낸다고 알리는 것은 세션이 시트가 사라질 때 한다.
 * 돌려준 함수는 묻지 않고 닫아야 할 때(레시피 초안, 화면 안내 단추, 45.8 "묻지 않는 때") 닫기 전에 부른다.
 */
export function useStopTalkGuard({
  active,
  hasLines,
}: StopTalkGuardOptions): () => void {
  return usePreventRemove(active, ({ repeat }) => {
    Alert.alert(
      STOP_TITLE,
      hasLines ? `${STOP_BODY} ${STOP_BODY_LINES}` : STOP_BODY,
      [
        { text: STOP_KEEP, style: "cancel" },
        { text: STOP_CONFIRM, style: "destructive", onPress: repeat },
      ],
    );
  });
}
