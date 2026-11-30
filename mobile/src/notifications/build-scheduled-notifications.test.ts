/**
 * 일요일 알림 예약 목록 (F2-22, docs/design-v2.md 11.1). 실제로 울리는지는 실기기에서 본다.
 */
import { makeWeekPlanView } from "../plan/testing/plan-fixtures";
import { kstInstant } from "../time/kst-instant";
import { buildScheduledNotifications } from "./build-scheduled-notifications";

const TODAY = "2026-12-02"; // 수요일
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";

function build(
  nextWeek: Parameters<typeof makeWeekPlanView>[2] | "unknown",
  now = kstInstant(TODAY, "10:00"),
  today = TODAY,
) {
  const weeks = [makeWeekPlanView(THIS_WEEK, today, { status: "confirmed" })];
  if (nextWeek !== "unknown") {
    weeks.push(makeWeekPlanView(NEXT_WEEK, today, nextWeek));
  }
  return buildScheduledNotifications({ now, today, weeks });
}

describe("F2-22 일요일 알림", () => {
  it("1번: 다음 주 식단이 없으면 다가오는 일요일 한국 16:00에 '다음 주 식단 초안' (N1), 누르면 그 주 월요일", () => {
    expect(build(null)).toEqual([
      {
        identifier: "week-2026-12-07-ready",
        date: kstInstant("2026-12-06", "16:00"),
        title: "다음 주 식단 초안",
        body: "12.7(월) ~ 12.13(일) 초안을 만들어 두었습니다. 확정하면 장보기 목록이 만들어집니다.",
        threadIdentifier: "week",
        data: {
          planDay: { kind: "day", weekStart: NEXT_WEEK, day: NEXT_WEEK },
        },
      },
    ]);
  });

  it("앱이 다음 주를 아직 읽지 않았으면 식단 없음으로 보고 N1", () => {
    expect(build("unknown").map((item) => item.title)).toEqual([
      "다음 주 식단 초안",
    ]);
  });

  it("3번 (Q29 A): 다음 주가 이미 초안이면 '확정 전' (N2)", () => {
    const [item] = build({ status: "draft" });
    expect(item.title).toBe("다음 주 식단 확정 전");
    expect(item.body).toBe(
      "12.7(월) ~ 12.13(일) 식단이 초안으로 있습니다. 확정하면 장보기 목록이 만들어집니다.",
    );
    expect(item.date).toEqual(kstInstant("2026-12-06", "16:00"));
  });

  it("4번 (Q42 A): 다음 주를 확정했으면 일요일 알림이 없다 (확정한 뒤 다시 만들면 빠진다 = 취소)", () => {
    expect(build({ status: "confirmed" })).toEqual([]);
    // 일요일 15:59에 확정해도 같다
    expect(
      build(
        { status: "confirmed" },
        kstInstant("2026-12-06", "15:59"),
        "2026-12-06",
      ),
    ).toEqual([]);
  });

  it("5번 (Q31 B): 일요일 16:00이 지나면 그 주에는 더 없고 다음 일요일 하나뿐 (월요일 알림 없음)", () => {
    const sunday = "2026-12-06";
    const after = build(
      { status: "draft" },
      kstInstant(sunday, "16:00"),
      sunday,
    );
    expect(after).toHaveLength(1);
    expect(after[0].date).toEqual(kstInstant("2026-12-13", "16:00"));
    // 그 일요일 다음 주(12.14 주)는 앱이 아직 모르므로 N1
    expect(after[0].identifier).toBe("week-2026-12-14-ready");
    expect(after[0].data.planDay).toEqual({
      kind: "day",
      weekStart: "2026-12-14",
      day: "2026-12-14",
    });
    // 15:59에는 아직 오늘 16:00
    expect(
      build({ status: "draft" }, kstInstant(sunday, "15:59"), sunday)[0].date,
    ).toEqual(kstInstant(sunday, "16:00"));
  });

  it("8번: 시각은 한국 16:00의 순간이다 (폰 시간대와 상관없이 UTC 07:00)", () => {
    expect(build(null)[0].date.toISOString()).toBe("2026-12-06T07:00:00.000Z");
  });

  it("연도를 넘는 주는 양쪽에 연도를 붙인다 (1.13)", () => {
    const today = "2026-12-23";
    const items = buildScheduledNotifications({
      now: kstInstant(today, "10:00"),
      today,
      weeks: [makeWeekPlanView("2026-12-21", today, { status: "confirmed" })],
    });
    expect(items[0].body).toBe(
      "2026.12.28(월) ~ 2027.1.3(일) 초안을 만들어 두었습니다. 확정하면 장보기 목록이 만들어집니다.",
    );
  });
});
