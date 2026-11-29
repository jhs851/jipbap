/**
 * 앞으로 울릴 알림을 지금 아는 값으로 다시 예약하는 자리 (docs/design-v2.md 11.1 "무엇을 언제 예약하나", stack-v2 F.4).
 * 권한이 허용일 때 앱이 뜰 때·다시 나타날 때 부른다(notification-boot.tsx). 아이폰 설정에서 알림을 나중에 켜도
 * 다음에 앱이 나타나면 예약된다 (F2-17 4번).
 *
 * 무엇을 예약할지는 아직 없다: 일요일 알림(N1·N2)은 F2-22, 평가 요청(N4·N5)은 F2-19가 여기에 채운다.
 * 채울 때 지킬 것: 전부 지우고 다시 넣는다(cancelAllScheduledNotificationsAsync), iOS가 맡아 두는 로컬 알림은 64개까지다
 * (stack-v2 F.4, F2-17 5번).
 */
export async function rescheduleNotifications(): Promise<void> {
  // F2-19·F2-22에서 채운다
}
