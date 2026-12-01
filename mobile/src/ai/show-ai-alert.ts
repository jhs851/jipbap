import { Alert } from "react-native";
import { DISABLED_ALERT, OUTDATED_ALERT } from "./ai-messages";

/** 꺼진 막대를 눌렀을 때 (v2 14.3), 앱의 동의 문구가 옛것일 때 (33.1). 버튼은 확인 하나 */
export function showAiAlert(kind: "disabled" | "outdated") {
  const alert = kind === "disabled" ? DISABLED_ALERT : OUTDATED_ALERT;
  Alert.alert(alert.title, alert.body, [{ text: alert.ok }]);
}
