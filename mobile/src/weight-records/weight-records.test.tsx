import * as Haptics from "expo-haptics";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Alert } from "react-native";
import type {
  BodyProfileReadView,
  BodyProfileView,
  WeightRecordView,
} from "../../../domain/body-profile.ts";
import type { BodyRecommendationView } from "../../../domain/body-recommendation.ts";
import { json } from "../testing/fake-response";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";

jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));

jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
}));

// 막대 단추(Stack.Toolbar)는 시스템이 그려 테스트 화면에 나오지 않는다. 같은 동작을 보통 버튼으로 그린다.
jest.mock("./weight-records-toolbar", () => {
  const { Pressable, Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  const { router } =
    jest.requireActual<typeof import("expo-router")>("expo-router");
  const { addWeightHref } = jest.requireActual<
    typeof import("./weight-record-paths")
  >("./weight-record-paths");
  return {
    WeightRecordsToolbar: () => (
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(addWeightHref())}
      >
        <Text>막대 몸무게 넣기</Text>
      </Pressable>
    ),
  };
});

const APP_DIR = "./src/app";
/** 계산 예 파의 오늘 (Q-T3-6 A) */
const TODAY = "2027-01-04";

/** 계산 예 가를 2026-12-07에 저장한 몸 정보 (계산 예 파의 앞 상태) */
const PROFILE_GA: BodyProfileView = {
  birthYear: 1991,
  sex: "male",
  heightCm: 175,
  heightSource: "manual",
  activity: "sedentary",
  strengthTraining: true,
  goalKind: "lose",
  goalAmountKg: 5,
  goalWeeks: 13,
  goalSetOn: "2026-12-07",
  goalTargetWeightKg: 70,
  goalTargetDate: "2027-03-08",
  bmrKcal: null,
  bmrMeasuredOn: null,
  bmrWeightKg: null,
};

/** 계산 예 파: 지금 몸무게 73.0으로 다시 계산 */
const PA: BodyRecommendationView = {
  kcal: 2160,
  proteinG: 146,
  bmr: { kcal: 1655, source: "calculated" },
  warnings: [],
  savable: true,
  remeasureBmr: false,
  goalReached: false,
  currentWeight: { date: TODAY, weightKg: 73, source: "manual" },
  staleWeight: null,
  disclaimer: "의학 조언 문구",
};

let server: FakeServer;
/** 서버의 몸무게 기록 (최신순으로 돌려준다) */
let records: WeightRecordView[];
let staleSince: string | null;
let profile: BodyProfileView | null;
let putReply: "ok" | "network" | "consent";
let deleteReply: "ok" | "network";
let puts: { date: string; body: Record<string, unknown> }[];
let deletes: string[];
let applied: { kcal: number; proteinG: number }[];

function sorted(): WeightRecordView[] {
  return [...records].sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** 서버처럼 지금 몸무게 = 몸무게가 있는 가장 최근 줄 */
function readView(): BodyProfileReadView {
  const current = sorted().find((record) => record.weightKg !== null);
  return {
    profile,
    currentWeight:
      current === undefined || current.weightKg === null
        ? null
        : {
            date: current.date,
            weightKg: current.weightKg,
            source: current.source,
          },
    staleWeight: staleSince === null ? null : { since: staleSince },
  };
}

function installEndpoints() {
  const previous = globalThis.fetch;
  globalThis.fetch = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      if (path === "/api/today") {
        return json(200, { ok: true, today: TODAY, weekStart: TODAY });
      }
      if (path === "/api/weight-records") {
        return json(200, { ok: true, view: sorted() });
      }
      const day = path.match(/^\/api\/weight-records\/(\d{4}-\d{2}-\d{2})$/);
      if (day !== null && method === "PUT") {
        if (putReply === "network")
          throw new TypeError("Network request failed");
        if (putReply === "consent") {
          return json(403, { ok: false, reason: "body_consent_required" });
        }
        const body = JSON.parse(String(init?.body)) as {
          weightKg: number;
          skeletalMuscleKg?: number;
        };
        puts.push({ date: day[1], body });
        records = [
          ...records.filter((record) => record.date !== day[1]),
          {
            date: day[1],
            weightKg: body.weightKg,
            skeletalMuscleKg: body.skeletalMuscleKg ?? null,
            bodyFatPct: null,
            source: "manual",
          },
        ];
        staleSince = null;
        return json(200, { ok: true });
      }
      if (day !== null && method === "DELETE") {
        if (deleteReply === "network") {
          throw new TypeError("Network request failed");
        }
        deletes.push(day[1]);
        records = records.filter((record) => record.date !== day[1]);
        return json(200, { ok: true });
      }
      if (path === "/api/body-profile" && method === "GET") {
        return json(200, { ok: true, view: readView() });
      }
      if (path === "/api/body-profile/recommendation") {
        if (readView().currentWeight === null) {
          return json(200, { ok: false, reason: "no_current_weight" });
        }
        return json(200, { ok: true, view: PA });
      }
      if (path === "/api/body-profile/recommendation/apply") {
        const body = JSON.parse(String(init?.body)) as {
          kcal: number;
          proteinG: number;
        };
        applied.push(body);
        server.settings = {
          ...server.settings,
          dailyKcal: body.kcal,
          dailyProteinG: body.proteinG,
        };
        return json(200, { ok: true });
      }
      return previous(input, init);
    },
  ) as typeof fetch;
}

beforeEach(() => {
  jest.clearAllMocks();
  server = createFakeServer(TODAY);
  installFakeServer(server);
  server.me = {
    ...server.me,
    bodyConsent: {
      storage: { status: "agreed", version: "e2e-test" },
      ai: { status: "none", version: "e2e-test" },
    },
  };
  // 계산 예 가를 저장해 둔 상태 (F3-30 4번)
  server.settings = { ...server.settings, dailyKcal: 2140, dailyProteinG: 150 };
  profile = PROFILE_GA;
  records = [
    {
      date: "2026-12-07",
      weightKg: 75,
      skeletalMuscleKg: null,
      bodyFatPct: null,
      source: "manual",
    },
  ];
  staleSince = null;
  putReply = "ok";
  deleteReply = "ok";
  puts = [];
  deletes = [];
  applied = [];
  installEndpoints();
});

afterEach(() => {
  jest.restoreAllMocks();
});

function answerAlert(label: string) {
  return jest
    .spyOn(Alert, "alert")
    .mockImplementation((_title, _message, buttons) => {
      queueMicrotask(() =>
        buttons?.find((button) => button.text === label)?.onPress?.(),
      );
    });
}

async function openProfile() {
  await renderRouter(APP_DIR, { initialUrl: "/settings/body-profile" });
  await screen.findByTestId("body-current-weight");
}

async function addToday(weight: string) {
  await fireEvent.press(
    screen.getByRole("button", { name: "오늘 몸무게 넣기" }),
  );
  await screen.findByTestId("weight-entry-screen");
  await fireEvent.changeText(
    await screen.findByTestId("weight-entry-weight"),
    weight,
  );
  await fireEvent.press(screen.getByRole("button", { name: "저장" }));
}

describe("F3-30 몸무게 기록과 다시 계산 (design-v3 49장)", () => {
  it("1번: 오늘 72.4 kg을 넣으면 몸 정보 화면에 완료 알림 줄과 맨 위 줄 72.4 kg · 직접", async () => {
    await openProfile();
    await addToday("72.4");
    expect(
      await screen.findByText("1.4(월) 몸무게 72.4 kg을 기록했습니다."),
    ).toBeOnTheScreen();
    expect(puts).toEqual([{ date: TODAY, body: { weightKg: 72.4 } }]);
    expect(
      await screen.findByRole("button", {
        name: "1월 4일 월요일, 72.4킬로그램, 직접",
      }),
    ).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("1번: 같은 날 72.0으로 다시 넣으면 그날 기록 설명 줄이 보이고, 저장하면 줄 하나가 72.0", async () => {
    records.push({
      date: TODAY,
      weightKg: 72.4,
      skeletalMuscleKg: null,
      bodyFatPct: null,
      source: "manual",
    });
    await openProfile();
    await fireEvent.press(
      screen.getByRole("button", { name: "오늘 몸무게 넣기" }),
    );
    expect(
      await screen.findByText(
        "이 날 직접 넣은 기록(72.4 kg)이 있습니다. 저장하면 넣은 값으로 바뀝니다.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.changeText(
      screen.getByTestId("weight-entry-weight"),
      "72.0",
    );
    await fireEvent.press(screen.getByRole("button", { name: "저장" }));
    expect(
      await screen.findByRole("button", {
        name: "1월 4일 월요일, 72.0킬로그램, 직접",
      }),
    ).toBeOnTheScreen();
    expect(
      records.filter((record) => record.date === TODAY).map((r) => r.weightKg),
    ).toEqual([72]);
  });

  it("1번: 몸무게 칸이 비면 저장을 누를 수 없다", async () => {
    await openProfile();
    await fireEvent.press(
      screen.getByRole("button", { name: "오늘 몸무게 넣기" }),
    );
    await screen.findByTestId("weight-entry-weight");
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
  });

  it("6번: 저장 실패(서버에 닿지 못함)면 단추 아래 문구, 입력이 남고 기록되지 않는다", async () => {
    putReply = "network";
    await openProfile();
    await addToday("72.4");
    expect(
      await screen.findByText(
        "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("weight-entry-weight").props.value).toBe("72.4");
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("범위 밖 몸무게는 보내지 않고 칸 문구와 입력을 확인해 주세요", async () => {
    await openProfile();
    await addToday("300.1");
    expect(
      await screen.findByText("몸무게는 30.0~300.0 kg 사이로 넣어 주세요."),
    ).toBeOnTheScreen();
    expect(screen.getByText("입력을 확인해 주세요.")).toBeOnTheScreen();
    expect(puts).toEqual([]);
  });

  it("2번: 기록을 고치면 목록이 바뀌고, 바꾸지 않으면 저장을 누를 수 없다", async () => {
    await openProfile();
    await fireEvent.press(
      screen.getByRole("button", {
        name: "12월 7일 월요일, 75.0킬로그램, 직접",
      }),
    );
    await screen.findByTestId("weight-entry-screen");
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
    await fireEvent.changeText(
      screen.getByTestId("weight-entry-weight"),
      "74.5",
    );
    await fireEvent.press(screen.getByRole("button", { name: "저장" }));
    expect(
      await screen.findByRole("button", {
        name: "12월 7일 월요일, 74.5킬로그램, 직접",
      }),
    ).toBeOnTheScreen();
    expect(puts).toEqual([{ date: "2026-12-07", body: { weightKg: 74.5 } }]);
  });

  it("2번: 마지막 기록을 지우면 기록 없음, 다시 계산은 몸무게를 넣어 주세요", async () => {
    const alert = answerAlert("지우기");
    await openProfile();
    await fireEvent.press(
      screen.getByRole("button", {
        name: "12월 7일 월요일, 75.0킬로그램, 직접",
      }),
    );
    await fireEvent.press(
      await screen.findByRole("button", { name: "이 기록 지우기" }),
    );
    expect(alert).toHaveBeenCalledWith(
      "이 몸무게 기록을 지울까요?",
      "2026.12.7(월) 75.0 kg 기록이 지워지고 되돌릴 수 없습니다. 남은 몸무게 기록이 없어 하루 기준을 다시 계산하려면 몸무게를 새로 넣어야 합니다.",
      expect.any(Array),
    );
    expect(
      await screen.findByText("몸무게 기록을 지웠습니다."),
    ).toBeOnTheScreen();
    expect(deletes).toEqual(["2026-12-07"]);
    expect(await screen.findByTestId("body-weight-none")).toBeOnTheScreen();

    alert.mockRestore();
    await fireEvent.press(
      screen.getByRole("button", { name: "하루 기준 다시 계산" }),
    );
    expect(await screen.findByText("몸무게를 넣어 주세요")).toBeOnTheScreen();
  });

  it("2번: 지우기 실패면 줄이 그대로이고 단추 아래 문구", async () => {
    deleteReply = "network";
    answerAlert("지우기");
    await openProfile();
    await fireEvent.press(
      screen.getByRole("button", {
        name: "12월 7일 월요일, 75.0킬로그램, 직접",
      }),
    );
    await fireEvent.press(
      await screen.findByRole("button", { name: "이 기록 지우기" }),
    );
    expect(
      await screen.findByText("지우지 못했습니다. 잠시 뒤 다시 시도해 주세요."),
    ).toBeOnTheScreen();
    expect(records).toHaveLength(1);
  });

  it("2번: 몸무게 기록 화면에서 지우면 그 화면의 완료 알림 줄, 마지막이면 빈 기록", async () => {
    answerAlert("지우기");
    await renderRouter(APP_DIR, { initialUrl: "/settings/weight-records" });
    expect(await screen.findByText("2026년 12월")).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", {
        name: "12월 7일 월요일, 75.0킬로그램, 직접",
      }),
    );
    await fireEvent.press(
      await screen.findByRole("button", { name: "이 기록 지우기" }),
    );
    expect(
      await screen.findByText("몸무게 기록을 지웠습니다."),
    ).toBeOnTheScreen();
    expect(await screen.findByText("몸무게 기록이 없습니다")).toBeOnTheScreen();
  });

  it("49.1: 기록이 6줄 이상이면 몸 정보 화면에 5줄과 모두 보기 (6)", async () => {
    records = ["01", "02", "03", "04", "05", "06"].map((day) => ({
      date: `2026-12-${day}`,
      weightKg: 75,
      skeletalMuscleKg: null,
      bodyFatPct: null,
      source: "manual" as const,
    }));
    await openProfile();
    expect(
      await screen.findByRole("button", { name: "모두 보기 (6)" }),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("weight-record-2026-12-01")).toBeNull();
    expect(screen.getByTestId("weight-record-2026-12-02")).toBeOnTheScreen();
  });

  it("3번: 오래된 몸무게면 권함 경고창, 이 몸무게로 계산이면 추천 기준 화면", async () => {
    staleSince = "2026-12-07";
    const alert = answerAlert("이 몸무게로 계산");
    await openProfile();
    expect(
      await screen.findByText(
        "2026.12.7(월) 뒤로 몸무게 기록이 없습니다. 하루 기준을 다시 계산하기 전에 지금 몸무게를 넣으면 더 맞는 기준이 나옵니다.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "하루 기준 다시 계산" }),
    );
    expect(alert).toHaveBeenCalledWith(
      "지금 몸무게를 먼저 넣을까요?",
      "마지막 몸무게는 2026.12.7(월)의 75.0 kg입니다. 2주 넘게 지난 몸무게로 계산하면 기준이 지금 몸과 맞지 않을 수 있습니다.",
      expect.any(Array),
    );
    expect(
      await screen.findByTestId("body-recommendation-screen"),
    ).toBeOnTheScreen();
  });

  it("3·4번: 권함에서 몸무게 넣기 → 73.0 저장하면 넣기 화면 대신 계산 예 파 결과, 확인하면 저장", async () => {
    staleSince = "2026-12-07";
    answerAlert("몸무게 넣기");
    await openProfile();
    await fireEvent.press(
      screen.getByRole("button", { name: "하루 기준 다시 계산" }),
    );
    await fireEvent.changeText(
      await screen.findByTestId("weight-entry-weight"),
      "73.0",
    );
    jest.restoreAllMocks();
    installEndpoints();
    await fireEvent.press(screen.getByRole("button", { name: "저장" }));
    expect(
      await screen.findByLabelText(
        "칼로리, 지금 2,140킬로칼로리에서 추천 2,160킬로칼로리",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("weight-entry-screen")).toBeNull();
    expect(screen.queryByText(/몸무게 .* kg을 기록했습니다/)).toBeNull();

    await fireEvent.press(
      screen.getByRole("button", { name: "이 기준으로 저장" }),
    );
    expect(
      await screen.findByText(
        "하루 기준을 바꿨습니다: 2,160 kcal · 단백질 146 g",
      ),
    ).toBeOnTheScreen();
    expect(applied).toEqual([{ kcal: 2160, proteinG: 146 }]);
  });

  it("6번: AI가 꺼진 사람도 넣기·다시 계산이 된다 (AI를 보지 않는다)", async () => {
    server.me = { ...server.me, aiEnabled: false };
    await openProfile();
    await addToday("73.0");
    expect(
      await screen.findByText("1.4(월) 몸무게 73.0 kg을 기록했습니다."),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "하루 기준 다시 계산" }),
    );
    expect(
      await screen.findByLabelText(
        "칼로리, 지금 2,140킬로칼로리에서 추천 2,160킬로칼로리",
      ),
    ).toBeOnTheScreen();
  });

  it("47.2: 넣기가 403이면 ① 시트가 열린다", async () => {
    putReply = "consent";
    await openProfile();
    await addToday("72.4");
    expect(
      await screen.findByTestId("body-storage-consent-sheet"),
    ).toBeOnTheScreen();
  });
});
