/**
 * 일요일 알림 예약 목록 (F2-22, docs/design-v2.md 11.1). 실제로 울리는지는 실기기에서 본다.
 */

import type { RatingReminders } from "../../../domain/rating-reminder.ts";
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
  // 일요일 알림만 본다 (평가 요청은 아래 묶음)
  return buildScheduledNotifications({
    now,
    today,
    weeks,
    ratingReminders: undefined,
  });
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
      ratingReminders: undefined,
    });
    expect(items[0].body).toBe(
      "2026.12.28(월) ~ 2027.1.3(일) 초안을 만들어 두었습니다. 확정하면 장보기 목록이 만들어집니다.",
    );
  });
});

const DEFAULT_REMINDERS: RatingReminders = {
  lunch: { enabled: true, time: "14:00" },
  dinner: { enabled: true, time: "21:00" },
};

/** 이번 주(확정)만 아는 앱의 평가 요청 목록 */
function ratings(
  week: Parameters<typeof makeWeekPlanView>[2],
  now = kstInstant(TODAY, "10:00"),
  reminders: RatingReminders | "unknown" = DEFAULT_REMINDERS,
) {
  return buildScheduledNotifications({
    now,
    today: TODAY,
    // 다음 주는 확정이라 일요일 알림이 없다
    weeks: [
      makeWeekPlanView(THIS_WEEK, TODAY, week),
      makeWeekPlanView(NEXT_WEEK, TODAY, { status: "confirmed" }),
    ],
    ratingReminders: reminders === "unknown" ? undefined : reminders,
  }).filter((item) => item.threadIdentifier === "rating");
}

describe("F2-19 끼니 뒤 평가 요청", () => {
  it("1번: 오늘 점심은 설정 시각 14:00에 '오늘 점심 어땠어요?' + 메뉴 이름, 저녁은 21:00. 버튼 묶음과 그 칸·레시피를 싣는다", () => {
    const list = ratings({ status: "confirmed" });
    const today = list.filter(
      (item) =>
        item.data.planDay.kind === "day" && item.data.planDay.day === TODAY,
    );
    expect(today).toEqual([
      {
        identifier: expect.stringMatching(/^rating-2026-12-02-lunch-\d+$/),
        date: kstInstant(TODAY, "14:00"),
        title: "오늘 점심 어땠어요?",
        body: "소고기 안심 + 밥",
        threadIdentifier: "rating",
        categoryIdentifier: "rating",
        data: {
          planDay: { kind: "day", weekStart: THIS_WEEK, day: TODAY },
          ratedMeal: {
            date: TODAY,
            slot: "lunch",
            recipeId: expect.any(Number),
          },
        },
      },
      expect.objectContaining({
        date: kstInstant(TODAY, "21:00"),
        title: "오늘 저녁 어땠어요?",
        body: "돼지 목살 구이 + 밥",
      }),
    ]);
  });

  it("오늘부터 앱이 아는 날(이번 주 끝, 읽어 둔 다음 주)까지 날마다 점심·저녁 (간식 없음, 지난 날 없음)", () => {
    const list = ratings({ status: "confirmed" });
    // 이번 주 수~일 5일 × 2 + 다음 주 7일 × 2
    expect(list).toHaveLength(24);
    expect(list.some((item) => item.title.includes("간식"))).toBe(false);
    expect(list.every((item) => item.date > kstInstant(TODAY, "00:00"))).toBe(
      true,
    );
  });

  it("2번: 외식·스킵·치팅 칸에는 없다", () => {
    const list = ratings({
      status: "confirmed",
      days: { 2: { lunch: "eat_out", dinner: "skip" }, 6: { lunch: "cheat" } },
    });
    const dates = (day: string) =>
      list
        .filter((item) => item.data.ratedMeal?.date === day)
        .map((item) => item.data.ratedMeal?.slot);
    expect(dates(TODAY)).toEqual([]);
    expect(dates("2026-12-06")).toEqual(["dinner"]);
  });

  it("4번: 이미 평가한 끼니는 없다", () => {
    const list = ratings({
      status: "confirmed",
      days: {
        2: {
          lunch: {
            name: "소고기 안심 + 밥",
            kcal: 650,
            proteinG: 53,
            rating: "meh",
          },
        },
      },
    });
    expect(
      list
        .filter((item) => item.data.ratedMeal?.date === TODAY)
        .map((item) => item.data.ratedMeal?.slot),
    ).toEqual(["dinner"]);
  });

  it("5번: 교체해 메뉴가 바뀌면 다시 만든 목록의 이름은 바뀐 메뉴다", () => {
    const list = ratings({
      status: "confirmed",
      days: {
        2: { lunch: { name: "연어 구이 + 밥", kcal: 700, proteinG: 50 } },
      },
    });
    expect(list[0].body).toBe("연어 구이 + 밥");
  });

  it("6번 (Q39 B): 점심 13:00이면 13:00에, 점심을 끄면 점심은 없고 저녁은 그대로", () => {
    const at13 = ratings({ status: "confirmed" }, kstInstant(TODAY, "10:00"), {
      ...DEFAULT_REMINDERS,
      lunch: { enabled: true, time: "13:00" },
    });
    expect(at13[0].date).toEqual(kstInstant(TODAY, "13:00"));
    const lunchOff = ratings(
      { status: "confirmed" },
      kstInstant(TODAY, "10:00"),
      {
        ...DEFAULT_REMINDERS,
        lunch: { enabled: false, time: "13:00" },
      },
    );
    expect(lunchOff.map((item) => item.data.ratedMeal?.slot)).toEqual(
      Array(12).fill("dinner"),
    );
  });

  it("7번: 오늘 15:00에 점심을 14:30으로 바꾸면 오늘 점심은 없고 내일부터 14:30. 저녁 20:00은 오늘부터", () => {
    const list = ratings({ status: "confirmed" }, kstInstant(TODAY, "15:00"), {
      lunch: { enabled: true, time: "14:30" },
      dinner: { enabled: true, time: "20:00" },
    });
    expect(list[0].date).toEqual(kstInstant(TODAY, "20:00"));
    expect(list[0].data.ratedMeal?.slot).toBe("dinner");
    expect(list[1].date).toEqual(kstInstant("2026-12-03", "14:30"));
  });

  it("설정을 아직 읽지 못했으면 평가 요청은 예약하지 않는다 (일요일 알림만)", () => {
    expect(
      ratings({ status: "confirmed" }, kstInstant(TODAY, "10:00"), "unknown"),
    ).toEqual([]);
  });

  it("F2-17 5번: 이번 주·다음 주를 다 알아도 iOS 한도 64개보다 훨씬 적다 (최대 일요일 1 + 평가 28)", () => {
    const monday = "2026-11-30";
    const list = buildScheduledNotifications({
      now: kstInstant(monday, "00:00"),
      today: monday,
      weeks: [
        makeWeekPlanView(THIS_WEEK, monday, { status: "confirmed" }),
        makeWeekPlanView(NEXT_WEEK, monday, { status: "draft" }),
      ],
      ratingReminders: DEFAULT_REMINDERS,
    });
    expect(list).toHaveLength(29);
  });
});
