/**
 * 위젯 타임라인 (F2-15, F2-16, docs/design-v2.md 10.2~10.7).
 * 위젯 화면 자체는 시뮬레이터·실기기에서 본다. 여기서는 "언제 무엇을 보이나"를 확인한다.
 */
import { makeWeekPlanView } from "../plan/testing/plan-fixtures";
import { color } from "../theme/tokens";
import { kstInstant } from "../time/kst-instant";
import { buildTodayTimeline } from "./build-today-timeline";
import type { TodayWidgetProps } from "./today-widget-props";
import { widgetPalette } from "./widget-palette";

const TODAY = "2026-11-30"; // 월요일
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";
const TIMES = { lunch: "14:00", dinner: "21:00" };

function build(
  now: Date,
  weeks = [makeWeekPlanView(THIS_WEEK, TODAY, { status: "confirmed" })],
  mealDoneTimes = TIMES,
) {
  return buildTodayTimeline({
    now,
    today: TODAY,
    weeks,
    mealDoneTimes,
    palette: widgetPalette,
    link: "jipbap://today",
  });
}

/** 그 순간 위젯이 보일 값 (타임라인에서 그 순간 이전의 마지막 칸) */
function shownAt(
  entries: ReturnType<typeof build>,
  at: Date,
): TodayWidgetProps {
  const shown = entries.filter((entry) => entry.date <= at).at(-1);
  if (shown === undefined) throw new Error("보일 칸이 없다");
  return shown.props;
}

function planOf(props: TodayWidgetProps) {
  if (props.content.kind !== "plan") {
    throw new Error(`식단 모양이 아니다: ${props.content.kind}`);
  }
  return props.content;
}

describe("오늘 식단 위젯의 타임라인", () => {
  test("F2-15 1번·10.11: 월요일 세 메뉴와 1,685 kcal / 161 g (홈 중간, 상태 표시 없음)", () => {
    const now = kstInstant(TODAY, "09:00");
    const props = shownAt(build(now), now);
    const content = planOf(props);
    expect(content.date).toBe("월 11.30");
    expect(content.kcal).toBe("1,685");
    expect(content.protein).toBe("단백질 161 g");
    // 10.11: 상태 표시는 위젯에서 빠졌다
    expect(content).not.toHaveProperty("status");
    expect(content.meals.map((meal) => meal.name)).toEqual([
      "소고기 안심 + 밥",
      "셰이크 2스쿱 + 바나나",
      "돼지 목살 구이 + 밥",
    ]);
    expect(props.reader.medium).toBe(
      "11월 30일 월요일, 1,685 kcal, 단백질 161 g, 점심 소고기 안심 + 밥, 간식 셰이크 2스쿱 + 바나나, 저녁 돼지 목살 구이 + 밥",
    );
    expect(props.palette.light.surface).toBe(color.light.surface);
    expect(props.palette.dark.surface).toBe(color.dark.surface);
    expect(props.link).toBe("jipbap://today");
  });

  test("10.11: 홈 작게는 날짜 + 하루 kcal + 세 끼, 잠금 직사각형은 점심·간식·저녁, 잠금 한 줄은 다음 끼니 (저녁 시각 17:00~20:59)", () => {
    const now = kstInstant(TODAY, "19:00");
    const props = shownAt(build(now), now);
    const content = planOf(props);
    // 홈 작게: 단백질·상태·다음 끼니 없이 세 끼 (위젯이 content.date·kcal·meals를 쓴다)
    expect(content.meals.map((meal) => meal.label)).toEqual([
      "점심",
      "간식",
      "저녁",
    ]);
    expect(props.reader.small).toBe(
      "11월 30일 월요일, 1,685 kcal, 점심 소고기 안심 + 밥, 간식 셰이크 2스쿱 + 바나나, 저녁 돼지 목살 구이 + 밥",
    );
    // 잠금 직사각형: 상태 자리에 간식
    expect(props.reader.rectangular).toBe(
      "점심 소고기 안심 + 밥, 간식 셰이크 2스쿱 + 바나나, 저녁 돼지 목살 구이 + 밥",
    );
    // 잠금 한 줄: 다음 끼니만, 합계 없음
    expect(props.inline).toBe("저녁 · 돼지 목살 구이 + 밥");
    expect(props.inline).not.toMatch(/kcal|g$/);
  });

  test("10.2 표: 다음 끼니가 시각마다 점심 → 간식 → 저녁 → 내일 점심으로 바뀐다 (F2-16 4번)", () => {
    const now = kstInstant(TODAY, "00:00");
    const entries = build(now);
    // 10.11부터 다음 끼니는 잠금 한 줄에만 보인다
    const nextAt = (time: string) =>
      shownAt(entries, kstInstant(TODAY, time)).inline.split(" · ")[0];
    expect(nextAt("13:59")).toBe("점심");
    expect(nextAt("14:00")).toBe("간식");
    expect(nextAt("16:59")).toBe("간식");
    expect(nextAt("17:00")).toBe("저녁");
    expect(nextAt("20:59")).toBe("저녁");
    expect(nextAt("21:00")).toBe("내일 점심");
    // 홈 작게의 합계는 자정까지 오늘 값
    expect(planOf(shownAt(entries, kstInstant(TODAY, "23:59"))).date).toBe(
      "월 11.30",
    );
    expect(shownAt(entries, kstInstant(TODAY, "21:00")).inline).toBe(
      "내일 점심 · 소고기 안심 + 밥",
    );
  });

  test("Q39 B: 점심·저녁 시각을 바꾸면 그 시각에 바뀐다 (점심 13:00, 저녁 20:00)", () => {
    const now = kstInstant(TODAY, "00:00");
    const entries = build(now, undefined, { lunch: "13:00", dinner: "20:00" });
    const nextAt = (time: string) =>
      shownAt(entries, kstInstant(TODAY, time)).inline.split(" · ")[0];
    expect(nextAt("12:59")).toBe("점심");
    expect(nextAt("13:00")).toBe("간식");
    expect(nextAt("19:59")).toBe("저녁");
    expect(nextAt("20:00")).toBe("내일 점심");
  });

  test("F2-16 2번: 앱을 열지 않아도 화요일 00:00에 화요일 값으로 바뀐다", () => {
    const weeks = [
      makeWeekPlanView(THIS_WEEK, TODAY, {
        status: "confirmed",
        days: {
          1: {
            lunch: { name: "연어 구이 + 밥", kcal: 700, proteinG: 50 },
            verdict: { kcal: 1735, proteinG: 158 },
          },
        },
      }),
    ];
    const entries = build(kstInstant(TODAY, "22:00"), weeks);
    const tuesday = planOf(shownAt(entries, kstInstant("2026-12-01", "00:00")));
    expect(tuesday.date).toBe("화 12.1");
    expect(tuesday.kcal).toBe("1,735");
    expect(tuesday.meals[0].name).toBe("연어 구이 + 밥");
    expect(shownAt(entries, kstInstant("2026-12-01", "00:00")).inline).toBe(
      "점심 · 연어 구이 + 밥",
    );
  });

  test("폰의 시간대와 상관없이 한국 시각이다: 자정은 UTC 전날 15:00", () => {
    expect(kstInstant("2026-12-01", "00:00").toISOString()).toBe(
      "2026-11-30T15:00:00.000Z",
    );
    expect(kstInstant("2026-11-30", "21:00").toISOString()).toBe(
      "2026-11-30T12:00:00.000Z",
    );
  });

  test("첫 칸은 지금 순간부터이고 지난 칸은 넘기지 않는다", () => {
    const now = kstInstant(TODAY, "15:30");
    const entries = build(now);
    expect(entries[0].date).toEqual(now);
    expect(entries[0].props.inline.startsWith("간식 · ")).toBe(true);
    expect(entries.every((entry) => entry.date >= now)).toBe(true);
  });

  test("F2-15 2번·10.11: 오늘에 외식 칸이 있으면 그 칸은 이름 자리에 외식 (판정 제외 표시는 하지 않는다)", () => {
    const weeks = [
      makeWeekPlanView(THIS_WEEK, TODAY, {
        status: "confirmed",
        days: { 0: { dinner: "eat_out" } },
      }),
    ];
    const now = kstInstant(TODAY, "18:00");
    const props = shownAt(build(now, weeks), now);
    const content = planOf(props);
    expect(content.meals[2]).toEqual({
      label: "저녁",
      name: "외식",
      fixed: true,
      mediumLabel: "저녁",
      icon: "",
    });
    // 합계는 서버 값 (외식 칸 0)
    expect(content.kcal).toBe("990");
    // 다음 끼니가 외식이면 건너뛰지 않고 그대로 (10.2)
    expect(props.inline).toBe("저녁 · 외식");
    expect(props.reader.rectangular).toBe(
      "점심 소고기 안심 + 밥, 간식 셰이크 2스쿱 + 바나나, 저녁 외식",
    );
  });

  test("F2-15 9번·10.11: 오늘이 치팅인 일요일은 이름 자리에 치팅밀, 기준을 못 맞춘 날도 상태 글자 없음", () => {
    const sunday = "2026-12-06";
    const weeks = [
      makeWeekPlanView(THIS_WEEK, sunday, {
        status: "confirmed",
        days: {
          5: {
            verdict: {
              kcal: 1500,
              proteinG: 140,
              status: "missed",
              reasons: ["kcal_low", "protein_low"],
            },
          },
          6: { dinner: "cheat" },
        },
      }),
    ];
    const entries = buildTodayTimeline({
      now: kstInstant("2026-12-05", "10:00"),
      today: "2026-12-05",
      weeks,
      mealDoneTimes: TIMES,
      palette: widgetPalette,
      link: "jipbap://today",
    });
    const saturday = planOf(
      shownAt(entries, kstInstant("2026-12-05", "10:00")),
    );
    expect(saturday.kcal).toBe("1,500");
    expect(saturday).not.toHaveProperty("status");
    const sundayNight = shownAt(entries, kstInstant(sunday, "18:00"));
    expect(planOf(sundayNight).meals[2].name).toBe("치팅밀");
    expect(sundayNight.inline).toBe("저녁 · 치팅밀");
  });

  test("F2-15 3번: 오늘이 속한 주에 식단이 없으면 4종 모두 식단 없음", () => {
    const weeks = [makeWeekPlanView(THIS_WEEK, TODAY, null)];
    const now = kstInstant(TODAY, "09:00");
    const props = shownAt(build(now, weeks), now);
    expect(props.content).toEqual({
      kind: "noPlan",
      home: { title: "오늘 식단이 없습니다", detail: "눌러서 식단 짜기" },
      rectangular: {
        title: "오늘 식단이 없습니다",
        detail: "눌러서 식단 짜기",
      },
    });
    expect(props.inline).toBe("오늘 식단 없음");
    expect(props.reader.medium).toBe("오늘 식단이 없습니다, 눌러서 식단 짜기");
  });

  test("일요일 밤: 다음 주를 읽어 두었으면 21시 이후 내일 점심이 다음 주 월요일 메뉴", () => {
    const sunday = "2026-12-06";
    const weeks = [
      makeWeekPlanView(THIS_WEEK, sunday, { status: "confirmed" }),
      makeWeekPlanView(NEXT_WEEK, sunday, {
        status: "draft",
        days: {
          0: { lunch: { name: "닭가슴살 + 밥", kcal: 600, proteinG: 60 } },
        },
      }),
    ];
    const entries = buildTodayTimeline({
      now: kstInstant(sunday, "20:00"),
      today: sunday,
      weeks,
      mealDoneTimes: TIMES,
      palette: widgetPalette,
      link: "jipbap://today",
    });
    expect(shownAt(entries, kstInstant(sunday, "21:30")).inline).toBe(
      "내일 점심 · 닭가슴살 + 밥",
    );
    // F2-16 5번: 월요일 00:30에는 다음 주 월요일 세 끼
    const monday = planOf(shownAt(entries, kstInstant(NEXT_WEEK, "00:30")));
    expect(monday.date).toBe("월 12.7");
    expect(monday.meals[0].name).toBe("닭가슴살 + 밥");
  });

  test("F2-16 5번: 다음 주 식단이 없으면 일요일 밤은 내일 식단 없음, 월요일 00:30은 식단 없음", () => {
    const sunday = "2026-12-06";
    const weeks = [
      makeWeekPlanView(THIS_WEEK, sunday, { status: "confirmed" }),
      makeWeekPlanView(NEXT_WEEK, sunday, null),
    ];
    const entries = buildTodayTimeline({
      now: kstInstant(sunday, "20:00"),
      today: sunday,
      weeks,
      mealDoneTimes: TIMES,
      palette: widgetPalette,
      link: "jipbap://today",
    });
    const night = shownAt(entries, kstInstant(sunday, "21:30"));
    expect(night.inline).toBe("내일 식단 없음");
    expect(shownAt(entries, kstInstant(NEXT_WEEK, "00:30")).content.kind).toBe(
      "noPlan",
    );
  });

  test("10.2·10.4: 앱이 내일을 모르면 21시 이후 오늘 끼니 끝, 자정부터는 받지 못함", () => {
    const sunday = "2026-12-06";
    const entries = buildTodayTimeline({
      now: kstInstant(sunday, "20:00"),
      today: sunday,
      weeks: [makeWeekPlanView(THIS_WEEK, sunday, { status: "confirmed" })],
      mealDoneTimes: TIMES,
      palette: widgetPalette,
      link: "jipbap://today",
    });
    const night = shownAt(entries, kstInstant(sunday, "21:30"));
    expect(night.inline).toBe("오늘 끼니 끝");
    const monday = shownAt(entries, kstInstant(NEXT_WEEK, "00:00"));
    expect(monday.content).toEqual({
      kind: "unknown",
      home: {
        title: "오늘 식단을 아직 받지 못했습니다",
        detail: "눌러서 앱 열기",
      },
      rectangular: {
        title: "오늘 식단을 받지 못했습니다",
        detail: "앱을 열어 주세요",
      },
    });
    expect(monday.inline).toBe("집밥 앱을 열어 주세요");
  });

  test("F2-15 9번: 가장 긴 메뉴 이름도 자르지 않고 넘긴다 (자르는 것은 위젯이 1줄·2줄로)", () => {
    const longName =
      "소고기 안심 스테이크와 구운 채소, 현미밥, 버섯 크림 수프 + 샐러드";
    const weeks = [
      makeWeekPlanView(THIS_WEEK, TODAY, {
        status: "confirmed",
        days: { 0: { lunch: { name: longName, kcal: 650, proteinG: 53 } } },
      }),
    ];
    const now = kstInstant(TODAY, "09:00");
    const props = shownAt(build(now, weeks), now);
    expect(planOf(props).meals[0].name).toBe(longName);
    expect(props.inline).toBe(`점심 · ${longName}`);
  });
  test("위젯에 넘기는 값에는 null이 없다 (iOS 공유 저장소가 null을 받지 못해 앱이 멈춘다, 시뮬레이터에서 찾은 문제)", () => {
    const sunday = "2026-12-06";
    const cases = [
      // 일요일 밤, 다음 주를 모름 (오늘 끼니 끝)
      [makeWeekPlanView(THIS_WEEK, sunday, { status: "confirmed" })],
      // 이번 주 식단 없음, 다음 주 초안
      [
        makeWeekPlanView(THIS_WEEK, sunday, null),
        makeWeekPlanView(NEXT_WEEK, sunday, { status: "draft" }),
      ],
      // 다음 주 식단 없음 (내일 식단 없음)
      [
        makeWeekPlanView(THIS_WEEK, sunday, { status: "confirmed" }),
        makeWeekPlanView(NEXT_WEEK, sunday, null),
      ],
    ];
    const hasNull = (value: unknown): boolean =>
      value === null ||
      (typeof value === "object" && Object.values(value).some(hasNull));
    for (const weeks of cases) {
      const entries = buildTodayTimeline({
        now: kstInstant(sunday, "00:30"),
        today: sunday,
        weeks,
        mealDoneTimes: TIMES,
        palette: widgetPalette,
        link: "jipbap://today",
      });
      for (const entry of entries) expect(hasNull(entry.props)).toBe(false);
    }
  });
});
