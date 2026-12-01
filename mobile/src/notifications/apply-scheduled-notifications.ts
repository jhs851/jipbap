/**
 * 알림 예약을 주어진 목록으로 바꾼다: 맡겨 둔 예약을 모두 지우고 목록대로 다시 넣는다 (stack-v2 F.4).
 * 지난번에 넣은 목록과 같으면 아무것도 하지 않는다. 이미 온 알림(알림 센터에 있는 것)은 지우지 않는다.
 * 시각은 날짜 트리거(정해진 순간)라 폰의 시간대를 바꿔도 같은 순간에 울린다.
 * iOS가 앱마다 맡아 두는 알림은 64개까지다 (stack-v2 F.13). 목록은 늘 그보다 훨씬 적다(최대 29개).
 *
 * **한 번에 하나씩** 적용한다. 설정의 시각을 연달아 바꾸면 목록이 잇달아 들어오는데, 앞 적용이 넣는 중에 뒤 적용이
 * 지우고 넣으면 같은 식별자(그 끼니)의 옛 시각이 나중에 덮어써 새 시각 알림이 사라졌다 (심바 실기기: 점심을 15:00으로
 * 바꿨는데 오지 않음). 그래서 적용 중에 들어온 목록은 기다렸다가 가장 마지막 것 하나만 적용한다.
 */
import type { ScheduledNotification } from "./build-scheduled-notifications";
import { notificationsModule } from "./notifications-module";

const IOS_PENDING_LIMIT = 64;

let applied: string | null = null;
/** 적용을 기다리는 가장 마지막 목록 */
let waiting: readonly ScheduledNotification[] | null = null;
/** 지금 하고 있는 적용 (없으면 끝난 약속) */
let running: Promise<void> = Promise.resolve();

function signatureOf(list: readonly ScheduledNotification[]): string {
  return JSON.stringify(
    list.map((item) => [item.identifier, item.date.getTime(), item.body]),
  );
}

export function applyScheduledNotifications(
  list: readonly ScheduledNotification[],
): Promise<void> {
  waiting = list;
  running = running.then(applyWaiting);
  return running;
}

async function applyWaiting(): Promise<void> {
  const list = waiting;
  waiting = null;
  if (list === null) return;
  const module = notificationsModule();
  if (module === null) return;
  const signature = signatureOf(list);
  if (signature === applied) return;
  applied = signature;
  try {
    await module.cancelAllScheduledNotificationsAsync();
    // 한도를 넘으면 가까운 것부터 남긴다 (iOS도 가까운 64개만 남긴다)
    const soonest = [...list]
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .slice(0, IOS_PENDING_LIMIT);
    for (const item of soonest) {
      await module.scheduleNotificationAsync({
        identifier: item.identifier,
        content: {
          title: item.title,
          body: item.body,
          data: item.data,
          threadIdentifier: item.threadIdentifier,
          ...(item.categoryIdentifier === undefined
            ? {}
            : { categoryIdentifier: item.categoryIdentifier }),
        } as Parameters<typeof module.scheduleNotificationAsync>[0]["content"],
        trigger: {
          type: module.SchedulableTriggerInputTypes.DATE,
          date: item.date,
        },
      });
    }
  } catch {
    // 다음에 다시 만들 때 처음부터 넣는다
    applied = null;
  }
}

/**
 * 맡겨 둔 예약을 모두 지운다 (로그아웃·로그인 끝남, F3-01 5번). 지난번 목록도 잊어서,
 * 다음 사람이 로그인하면 그 사람의 목록으로 처음부터 다시 넣는다. 진행 중인 적용이 끝난 뒤에 지운다.
 */
export function cancelAllScheduledNotifications(): Promise<void> {
  waiting = null;
  running = running.then(async () => {
    applied = null;
    const module = notificationsModule();
    if (module === null) return;
    try {
      await module.cancelAllScheduledNotificationsAsync();
    } catch {
      // 다음 적용 때 처음부터 다시 넣는다
    }
  });
  return running;
}

/** 테스트에서 "지난번 목록"을 잊게 한다 */
export function forgetAppliedNotifications(): void {
  applied = null;
  waiting = null;
}
