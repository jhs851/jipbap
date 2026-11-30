import { Linking, useWindowDimensions } from "react-native";
import { enableNotifications } from "../notifications/enable-notifications";
import {
  type NotificationPermission,
  useNotificationPermission,
} from "../notifications/notification-permission";
import { fontScale } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { TextButtonRow } from "../ui/text-button-row";
import { ValueRow } from "../ui/value-row";
import { ratingReminderRows } from "./rating-reminder-rows";
import { useRatingReminders } from "./use-rating-reminders";

/** 꼬리말 (docs/design-v2.md 11.5 표) */
const FOOTER: Record<NotificationPermission, string> = {
  undetermined:
    "알림을 켜면 일요일 오후 4시에 다음 주 식단 초안을, 위 시각에 평가 요청을 알립니다.",
  granted:
    "일요일 오후 4시에 다음 주 식단 초안을, 위 시각에 평가 요청을 알립니다. 알림 전체를 끄려면 아이폰 설정에서 바꿉니다.",
  denied:
    "알림이 꺼져 있어 일요일 초안 알림과 평가 요청이 오지 않습니다. 아이폰 설정 > 알림 > 집밥에서 켤 수 있습니다. 식단 확정과 평가는 앱에서 그대로 할 수 있습니다.",
};

/**
 * 설정의 "알림" 묶음 (docs/design-v2.md 11.5, F2-17 2번). 자리는 상시 재고 다음, AI 잠금 앞 (5.1의 7-1).
 * - 권한 칸: 아직 묻지 않음이면 **알림 켜기**(앞 경고창 없이 iOS 권한 창), 허용이면 **알림 켜짐**,
 *   거절이면 **알림 꺼짐**과 **아이폰 설정 열기**. 아이폰 설정에서 돌아오면 권한을 다시 읽어 바뀐다(notification-boot.tsx).
 * - 권한 칸 아래 평가 요청 칸(점심·저녁 스위치와 시각, F2-40). 권한 상태와 상관없이 늘 보이고 바로 저장된다.
 * - 권한 칸은 기기에서 바로 읽는다. 평가 요청 칸은 설정과 함께 읽고, 읽는 동안 그 자리만 뼈대다 (11.5).
 */
export function NotificationGroup() {
  const permission = useNotificationPermission();
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const reminders = useRatingReminders();
  return (
    <FormGroup
      header="알림"
      // 알림 네이티브 부분이 없는 빌드(permission null)에서는 권한 칸과 꼬리말 없이 평가 요청 칸만
      footer={permission === null ? undefined : FOOTER[permission]}
      testID="settings-notifications"
    >
      {permission === "undetermined" && (
        <TextButtonRow
          label="알림 켜기"
          onPress={() => {
            enableNotifications();
          }}
          testID="settings-notifications-enable"
        />
      )}
      {permission === "granted" && <ValueRow label="알림" value="켜짐" />}
      {permission === "denied" && <ValueRow label="알림" value="꺼짐" />}
      {permission === "denied" && (
        <TextButtonRow
          label="아이폰 설정 열기"
          onPress={() => {
            Linking.openSettings();
          }}
          testID="settings-notifications-open-settings"
        />
      )}
      {ratingReminderRows({
        value: reminders.value,
        notice: reminders.notice,
        colors,
        stacked,
        onChange: reminders.change,
      })}
    </FormGroup>
  );
}
