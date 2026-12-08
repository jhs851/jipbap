import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import { AppState, type AppStateStatus, Linking } from "react-native";
import type { BodyConsentView } from "../../../domain/body-consent.ts";
import type {
  BodyProfileReadView,
  WeightRecordView,
} from "../../../domain/body-profile.ts";
import { json } from "../testing/fake-response";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { resetHealthAppStoreForTest } from "./health-app-store";

jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));

// 기기 값 파일 (health-app-storage). 테스트마다 비운다
jest.mock("expo-file-system", () => {
  const files = new Map<string, string>();
  return {
    __files: files,
    File: class {
      name: string;
      constructor(_dir: string, name: string) {
        this.name = name;
      }
      get exists() {
        return files.has(this.name);
      }
      create() {
        files.set(this.name, "");
      }
      textSync() {
        return files.get(this.name) ?? "";
      }
      writeSync(text: string) {
        files.set(this.name, text);
      }
    },
    Paths: { document: "doc" },
  };
});

const { __files: files } = jest.requireMock<{ __files: Map<string, string> }>(
  "expo-file-system",
);

type HealthMock = {
  available: boolean;
  requestStatus: number;
  allow: boolean;
  allowed: boolean;
  sheetShown: number;
  failRead: boolean;
  samples: Record<string, { quantity: number; startDate: Date }[]>;
  earliest: Record<string, Date>;
};
const { __state: health } = jest.requireMock<{ __state: HealthMock }>(
  "@kingstinct/react-native-healthkit",
);

const MASS = "HKQuantityTypeIdentifierBodyMass";
const FAT = "HKQuantityTypeIdentifierBodyFatPercentage";
const HEIGHT = "HKQuantityTypeIdentifierHeight";

const appStateListeners = new Set<(state: AppStateStatus) => void>();

async function reappear() {
  await act(async () => {
    for (const listener of [...appStateListeners]) listener("background");
  });
  await act(async () => {
    for (const listener of [...appStateListeners]) listener("active");
  });
}

const LIMITED_TEXT =
  "건강 앱이 허용한 최근 기간(11.7(토) 이후)의 기록만 가져왔습니다. 그보다 앞의 몸무게는 직접 기록할 수 있습니다.";
const SEND_FAILED_TEXT =
  "건강 앱 기록을 보내지 못했습니다. 다음에 앱을 열 때 다시 보냅니다.";
const READ_FAILED_TEXT =
  "건강 앱을 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

function stored(): Record<string, unknown> {
  return JSON.parse(files.get("health-app.json") ?? "{}");
}

const APP_DIR = "./src/app";
const TODAY = "2026-12-08";

let server: FakeServer;
let records: WeightRecordView[];
/** 받은 건강 앱 묶음들 */
let posted: {
  date: string;
  weightKg: number | null;
  bodyFatPct: number | null;
}[][];
let postReply: "ok" | "network" | "consent";
let profilePuts: Record<string, unknown>[];

function at(text: string): Date {
  return new Date(`${text}+09:00`);
}

function setConsent(status: "agreed" | "outdated") {
  const view: BodyConsentView = {
    storage: { status, version: "e2e-test" },
    ai: { status: "none", version: "e2e-test" },
  };
  server.me = { ...server.me, bodyConsent: view };
}

function readView(): BodyProfileReadView {
  return { profile: null, currentWeight: null, staleWeight: null };
}

function installEndpoints() {
  const previous = globalThis.fetch;
  globalThis.fetch = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      if (path === "/api/today") {
        return json(200, { ok: true, today: TODAY, weekStart: "2026-12-07" });
      }
      if (path === "/api/weight-records") {
        return json(200, { ok: true, view: records });
      }
      if (path === "/api/weight-records/health" && method === "POST") {
        if (postReply === "network") {
          throw new TypeError("Network request failed");
        }
        if (postReply === "consent") {
          return json(403, { ok: false, reason: "body_consent_required" });
        }
        const { rows } = JSON.parse(String(init?.body)) as {
          rows: (typeof posted)[number];
        };
        posted.push(rows);
        let saved = 0;
        let unchanged = 0;
        let skipped = 0;
        for (const row of rows) {
          if (row.weightKg !== null && row.weightKg < 30) {
            skipped += 1;
            continue;
          }
          const kept = records.find((record) => record.date === row.date);
          if (kept?.weightKg === row.weightKg) {
            unchanged += 1;
            continue;
          }
          saved += 1;
          records = [
            ...records.filter((record) => record.date !== row.date),
            {
              date: row.date,
              weightKg: row.weightKg,
              skeletalMuscleKg: null,
              bodyFatPct: row.bodyFatPct,
              source: "health",
            },
          ];
        }
        return json(200, { ok: true, saved, unchanged, skipped });
      }
      if (path === "/api/body-profile" && method === "GET") {
        return json(200, { ok: true, view: readView() });
      }
      if (path === "/api/body-profile" && method === "PUT") {
        profilePuts.push(JSON.parse(String(init?.body)));
        return json(200, { ok: true });
      }
      if (path === "/api/me/body-storage-consent" && method === "POST") {
        setConsent("agreed");
        return json(200, { ok: true });
      }
      return previous(input, init);
    },
  ) as typeof fetch;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .spyOn(AppState, "addEventListener")
    .mockImplementation((_type, handler) => {
      appStateListeners.add(handler);
      return { remove: () => appStateListeners.delete(handler) };
    });
  appStateListeners.clear();
  files.clear();
  resetHealthAppStoreForTest();
  Object.assign(health, {
    available: true,
    requestStatus: 1,
    allow: true,
    allowed: false,
    sheetShown: 0,
    failRead: false,
    samples: {},
    earliest: {},
  });
  server = createFakeServer(TODAY);
  installFakeServer(server);
  setConsent("agreed");
  records = [];
  posted = [];
  postReply = "ok";
  profilePuts = [];
  installEndpoints();
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function openBodyProfile() {
  await renderRouter(APP_DIR, { initialUrl: "/settings/body-profile" });
  await screen.findByTestId("body-profile-screen");
}

async function link() {
  await fireEvent.press(
    await screen.findByRole("button", { name: "건강 앱에서 가져오기" }),
  );
}

describe("F3-32 건강 앱 연결·권한·상태 (design-v3 51.2~51.5)", () => {
  it("2번: 건강 앱이 없는 기기면 머리말·묶음·꼬리말이 없고 직접 기록은 된다", async () => {
    health.available = false;
    await openBodyProfile();
    await screen.findByTestId("body-add-today-weight");
    expect(screen.queryByText("건강 앱")).toBeNull();
    expect(screen.queryByTestId(/^health-group-/)).toBeNull();
    expect(
      screen.getByRole("button", { name: "오늘 몸무게 넣기" }),
    ).toBeOnTheScreen();
  });

  it("아직 연결 안 함: 글자 버튼 칸, 힌트, 꼬리말에 AI 안내 문장", async () => {
    await openBodyProfile();
    const button = await screen.findByRole("button", {
      name: "건강 앱에서 가져오기",
    });
    expect(button.props.accessibilityHint).toBe(
      "건강 앱의 몸무게, 체지방률, 키를 읽어 옵니다",
    );
    expect(
      screen.getByText(
        "건강 앱의 몸무게·체지방률·키를 읽어 옵니다. 건강 앱에는 아무것도 쓰지 않고, 가져온 값은 AI로 보내지 않습니다.",
      ),
    ).toBeOnTheScreen();
    // 권한을 묻기 전에는 읽지 않는다 (R-3 3장)
    expect(posted).toEqual([]);
  });

  it("3번·F3-33 1번: 가져오기 → 권한 시트 한 번 → 365일을 날짜마다 마지막 값으로 보냄 → 가져옴. 다시 눌러도 시트는 다시 뜨지 않는다", async () => {
    health.samples = {
      [MASS]: [
        { quantity: 74.84, startDate: at("2026-12-05T07:00:00") },
        { quantity: 74.2, startDate: at("2026-12-05T21:00:00") },
        { quantity: 25, startDate: at("2026-12-06T07:00:00") },
        { quantity: 73.9, startDate: at("2026-12-07T07:00:00") },
        // 365일보다 앞이라 읽지 않는다
        { quantity: 80, startDate: at("2025-12-01T07:00:00") },
      ],
      [FAT]: [{ quantity: 0.182, startDate: at("2026-12-05T21:00:00") }],
    };
    await openBodyProfile();
    await link();
    expect(
      await screen.findByText(
        "건강 앱에서 2일치 기록을 가져왔습니다. 범위를 벗어난 1일치는 건너뛰었습니다.",
      ),
    ).toBeOnTheScreen();
    expect(health.sheetShown).toBe(1);
    expect(posted).toEqual([
      [
        { date: "2026-12-05", weightKg: 74.2, bodyFatPct: 18.2 },
        { date: "2026-12-06", weightKg: 25, bodyFatPct: null },
        { date: "2026-12-07", weightKg: 73.9, bodyFatPct: null },
      ],
    ]);
    expect(screen.getByTestId("health-imported-at")).toHaveTextContent(
      /오늘 오(전|후) \d+:\d{2} 가져옴/,
    );
    // 몸무게 기록 목록이 다시 읽혀 건강 앱 줄이 보인다 (F3-33 3번)
    expect(
      await screen.findByText(/^74\.2 kg · 체지방률 18\.2%/),
    ).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "지금 가져오기" }),
    );
    expect(await screen.findByText("새 기록이 없습니다.")).toBeOnTheScreen();
    expect(health.sheetShown).toBe(1);
    // 새 값이 없으니 보내지 않는다
    expect(posted).toHaveLength(1);
  });

  it("4번: 읽기 거절(또는 값 없음)이면 한 모양·한 문구, 아이폰 설정 열기, 앱이 멈추지 않는다", async () => {
    health.allow = false;
    health.samples = {
      [MASS]: [{ quantity: 70, startDate: at("2026-12-07T07:00:00") }],
    };
    const openSettings = jest
      .spyOn(Linking, "openSettings")
      .mockResolvedValue(undefined);
    await openBodyProfile();
    await link();
    expect(await screen.findByTestId("health-group-empty")).toBeOnTheScreen();
    expect(screen.getByText("가져온 기록 없음")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "건강 앱에서 가져온 몸무게가 없습니다. 건강 앱에 기록이 없거나, 읽기 허용이 꺼져 있거나, 허용한 기간에 기록이 없을 수 있습니다. 허용과 기간은 아이폰 설정 > 건강 > 데이터 접근 및 기기 > 집밥에서 바꿉니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("health-notice")).toBeNull();
    const settings = screen.getByRole("button", { name: "아이폰 설정 열기" });
    expect(settings.props.accessibilityHint).toBe(
      "아이폰 설정을 엽니다. 읽기 허용은 그 안의 건강 항목에서 바꿉니다",
    );
    await fireEvent.press(settings);
    expect(openSettings).toHaveBeenCalledTimes(1);

    // 설정에서 허용을 켜고 돌아오면 조용히 다시 읽고, 새 줄이 오면 가져옴과 완료 알림
    health.allowed = true;
    await reappear();
    expect(
      await screen.findByText("건강 앱에서 1일치 기록을 가져왔습니다."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("health-group-imported")).toBeOnTheScreen();
  });

  it("몸무게 직접 기록하기는 몸무게 넣기 화면을 연다", async () => {
    health.allow = false;
    await openBodyProfile();
    await link();
    await fireEvent.press(
      await screen.findByRole("button", { name: "몸무게 직접 기록하기" }),
    );
    expect(await screen.findByTestId("weight-entry-screen")).toBeOnTheScreen();
  });

  it("5번: ①이 유효하지 않으면 ① 시트가 먼저, 동의하면 권한 단계로 이어진다", async () => {
    setConsent("outdated");
    health.samples = {
      [MASS]: [{ quantity: 70, startDate: at("2026-12-07T07:00:00") }],
    };
    await openBodyProfile();
    await link();
    await screen.findByTestId("body-storage-consent-sheet");
    expect(health.sheetShown).toBe(0);
    await fireEvent.press(
      screen.getByRole("button", { name: "동의하고 계속" }),
    );
    expect(
      await screen.findByText("건강 앱에서 1일치 기록을 가져왔습니다."),
    ).toBeOnTheScreen();
    expect(health.sheetShown).toBe(1);
  });

  it("서버가 403 body_consent_required면 ① 시트, 동의하면 다시 읽어 보낸다", async () => {
    health.samples = {
      [MASS]: [{ quantity: 70, startDate: at("2026-12-07T07:00:00") }],
    };
    postReply = "consent";
    await openBodyProfile();
    await link();
    await screen.findByTestId("body-storage-consent-sheet");
    postReply = "ok";
    await fireEvent.press(
      screen.getByRole("button", { name: "동의하고 계속" }),
    );
    expect(
      await screen.findByText("건강 앱에서 1일치 기록을 가져왔습니다."),
    ).toBeOnTheScreen();
  });

  it("건강 앱 읽기 실패: 실패 알림 줄, 상태는 그대로", async () => {
    health.failRead = true;
    await openBodyProfile();
    await link();
    expect(
      await screen.findByText(
        "건강 앱을 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
  });

  it("51.5: ①을 거두면 기기 값을 지워 아직 연결 안 함으로 돌아간다", async () => {
    health.samples = {
      [MASS]: [{ quantity: 70, startDate: at("2026-12-07T07:00:00") }],
    };
    await openBodyProfile();
    await link();
    await screen.findByTestId("health-group-imported");
    const { Alert } =
      jest.requireActual<typeof import("react-native")>("react-native");
    jest.spyOn(Alert, "alert").mockImplementation((_t, _b, buttons) => {
      buttons?.find((button) => button.style === "destructive")?.onPress?.();
    });
    const previous = globalThis.fetch;
    globalThis.fetch = jest.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (
          new URL(String(input)).pathname === "/api/me/body-storage-consent"
        ) {
          server.me = {
            ...server.me,
            bodyConsent: {
              storage: { status: "none", version: "e2e-test" },
              ai: { status: "none", version: "e2e-test" },
            },
          };
          return json(200, { ok: true });
        }
        return previous(input, init);
      },
    ) as typeof fetch;
    await fireEvent.press(screen.getByTestId("body-storage-withdraw"));
    await waitFor(() =>
      expect(screen.queryByTestId("health-group-imported")).toBeNull(),
    );
    expect(JSON.parse(files.get("health-app.json") ?? "{}")).toMatchObject({
      linked: false,
      lastNewAt: null,
      anchors: { weight: null, fat: null },
    });
  });
});

describe("F3-33 건강 앱 읽기와 기록 반영 (design-v3 51.4·51.6)", () => {
  it("1·7번: 보내기 실패면 실패 문구, 읽은 자리를 옮기지 않아 다음에 앱이 앞에 올 때 다시 보낸다 (같은 날 줄은 늘지 않는다)", async () => {
    health.samples = {
      [MASS]: [{ quantity: 70, startDate: at("2026-12-07T07:00:00") }],
    };
    postReply = "network";
    await openBodyProfile();
    await link();
    expect(
      await screen.findByText(
        "건강 앱 기록을 보내지 못했습니다. 다음에 앱을 열 때 다시 보냅니다.",
      ),
    ).toBeOnTheScreen();
    // 연결은 적혔고 새 줄을 보낸 적이 없으니 값 없음 모양 (51.7 오프라인에서 연결)
    expect(screen.getByTestId("health-group-empty")).toBeOnTheScreen();

    postReply = "ok";
    await reappear();
    await screen.findByTestId("health-group-imported");
    expect(posted).toEqual([
      [{ date: "2026-12-07", weightKg: 70, bodyFatPct: null }],
    ]);
    // 앱이 앞에 와서 저절로 읽을 때는 문구가 없다 (51.4 끝)
    expect(screen.queryByTestId("health-notice")).toBeNull();
    expect(records).toHaveLength(1);
  });

  it("1번: 그 뒤에는 새로 들어온 값만, 그날 값은 그날 마지막 값으로 다시 보낸다", async () => {
    health.samples = {
      [MASS]: [
        { quantity: 70, startDate: at("2026-12-06T07:00:00") },
        { quantity: 71, startDate: at("2026-12-07T21:00:00") },
      ],
    };
    await openBodyProfile();
    await link();
    await screen.findByTestId("health-group-imported");
    // 체중계 앱이 같은 날 아침 값을 늦게 옮김 → 그날 마지막 값(21시 71)은 그대로
    health.samples[MASS]?.push({
      quantity: 72,
      startDate: at("2026-12-07T07:00:00"),
    });
    await reappear();
    expect(posted[1]).toEqual([
      { date: "2026-12-07", weightKg: 71, bodyFatPct: null },
    ]);
  });

  it("4번: 일부 기간만 허용이면 알림을 한 번 보인다", async () => {
    health.samples = {
      [MASS]: [{ quantity: 70, startDate: at("2026-12-07T07:00:00") }],
    };
    health.earliest = { [MASS]: at("2026-11-07T00:00:00") };
    await openBodyProfile();
    await link();
    expect(
      await screen.findByText(
        "건강 앱이 허용한 최근 기간(11.7(토) 이후)의 기록만 가져왔습니다. 그보다 앞의 몸무게는 직접 기록할 수 있습니다.",
      ),
    ).toBeOnTheScreen();
    expect(JSON.parse(files.get("health-app.json") ?? "{}")).toMatchObject({
      limitedNoticeShown: true,
    });
  });

  it("51.14: 처음 연결에서 읽은 줄이 0이어도 일부 기간 줄은 보이고 적는다", async () => {
    health.allow = false;
    health.samples = {
      [MASS]: [{ quantity: 70, startDate: at("2026-12-07T07:00:00") }],
    };
    health.earliest = { [MASS]: at("2026-11-07T00:00:00") };
    jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
    await openBodyProfile();
    await link();
    await screen.findByTestId("health-group-empty");
    // 처음 연결은 읽은 줄이 0이라 완료 문구가 없지만, 일부 기간 줄은 이때 보인다
    expect(screen.getByText(LIMITED_TEXT)).toBeOnTheScreen();
    expect(stored()).toMatchObject({ limitedNoticeShown: true });
  });

  it("51.16: 설정에서 돌아와 새 줄이 없어도 일부 기간이면 그 줄 하나만 보이고 적는다", async () => {
    health.allow = false;
    jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
    await openBodyProfile();
    await link();
    await screen.findByTestId("health-group-empty");
    // 이 기기는 처음엔 일부 기간이 아니었다가, 설정에서 최근 기간만 허용으로 바꾸고 돌아옴 (그 기간에 기록 없음, 새 줄 없음)
    health.earliest = { [MASS]: at("2026-11-07T00:00:00") };
    await fireEvent.press(
      screen.getByRole("button", { name: "아이폰 설정 열기" }),
    );
    await reappear();
    expect(await screen.findByText(LIMITED_TEXT)).toBeOnTheScreen();
    expect(screen.queryByText("새 기록이 없습니다.")).toBeNull();
    expect(stored()).toMatchObject({ limitedNoticeShown: true });

    // 허용을 켜고 값이 들어와 가져옴이 된 뒤 지금 가져오기: 이미 보인 줄이라 다시 나오지 않는다
    health.allowed = true;
    health.samples = {
      [MASS]: [{ quantity: 70, startDate: at("2026-12-07T07:00:00") }],
    };
    await reappear();
    await screen.findByTestId("health-group-imported");
    await fireEvent.press(
      screen.getByRole("button", { name: "지금 가져오기" }),
    );
    expect(await screen.findByText("새 기록이 없습니다.")).toBeOnTheScreen();
    expect(screen.queryByText(LIMITED_TEXT)).toBeNull();
  });

  it("51.16: 설정에서 돌아와 새 줄 0이고 날짜를 모르면(earliest 없음) 알림 줄이 없고 적지 않는다", async () => {
    health.allow = false;
    jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
    await openBodyProfile();
    await link();
    await screen.findByTestId("health-group-empty");
    await fireEvent.press(
      screen.getByRole("button", { name: "아이폰 설정 열기" }),
    );
    await reappear();
    expect(screen.getByTestId("health-group-empty")).toBeOnTheScreen();
    expect(screen.queryByTestId("health-notice")).toBeNull();
    expect(stored()).toMatchObject({ limitedNoticeShown: false });
  });

  it("51.13 fe 2: 서버에 이미 있는 줄(unchanged)만 와도 처음이면 가져옴, 새 기록이 없습니다", async () => {
    // 로그아웃 뒤 다시 로그인한 기기: 기록은 서버에 다 있다
    records = [
      {
        date: "2026-12-07",
        weightKg: 70,
        skeletalMuscleKg: null,
        bodyFatPct: null,
        source: "health",
      },
    ];
    health.samples = {
      [MASS]: [{ quantity: 70, startDate: at("2026-12-07T07:00:00") }],
    };
    await openBodyProfile();
    await link();
    expect(
      await screen.findByTestId("health-group-imported"),
    ).toBeOnTheScreen();
    expect(screen.getByText("새 기록이 없습니다.")).toBeOnTheScreen();
  });

  it("51.13 fe 2: 새 줄 0이고 모두 범위 밖이면 새 기록이 없습니다 뒤에 건너뜀 문장", async () => {
    health.samples = {
      [MASS]: [{ quantity: 25, startDate: at("2026-12-07T07:00:00") }],
    };
    await openBodyProfile();
    await link();
    expect(
      await screen.findByText(
        "새 기록이 없습니다. 범위를 벗어난 1일치는 건너뛰었습니다.",
      ),
    ).toBeOnTheScreen();
  });

  it("51.13 fe 3: 다시 나타날 때 실패 줄은 저절로 읽기가 실패하면 남고, 성공하면 지워진다", async () => {
    health.samples = {
      [MASS]: [{ quantity: 70, startDate: at("2026-12-07T07:00:00") }],
    };
    postReply = "network";
    await openBodyProfile();
    await link();
    expect(await screen.findByText(SEND_FAILED_TEXT)).toBeOnTheScreen();
    // 여전히 오프라인
    await reappear();
    expect(screen.getByText(SEND_FAILED_TEXT)).toBeOnTheScreen();
    // 다시 연결됨
    postReply = "ok";
    await reappear();
    await screen.findByTestId("health-group-imported");
    expect(screen.queryByText(SEND_FAILED_TEXT)).toBeNull();
  });

  it("51.4: 다시 나타날 때 저절로 읽기가 ① 필요(403)로 끝나면 실패 줄을 지운다", async () => {
    health.samples = {
      [MASS]: [{ quantity: 70, startDate: at("2026-12-07T07:00:00") }],
    };
    postReply = "network";
    await openBodyProfile();
    await link();
    expect(await screen.findByText(SEND_FAILED_TEXT)).toBeOnTheScreen();
    // 다시 연결됐는데 서버에서는 ①이 거둬졌다
    postReply = "consent";
    await reappear();
    await waitFor(() =>
      expect(screen.queryByText(SEND_FAILED_TEXT)).toBeNull(),
    );
  });

  it("51.13 fe 3: 저절로 읽지 않는 때(권한 단계에서 실패해 연결 전)는 다시 나타나면 실패 줄을 바로 지운다", async () => {
    const kit = jest.requireMock<{
      requestAuthorization: () => Promise<boolean>;
    }>("@kingstinct/react-native-healthkit");
    jest
      .spyOn(kit, "requestAuthorization")
      .mockRejectedValueOnce(new Error("권한 단계 실패"));
    await openBodyProfile();
    await link();
    expect(await screen.findByText(READ_FAILED_TEXT)).toBeOnTheScreen();
    await reappear();
    expect(screen.queryByText(READ_FAILED_TEXT)).toBeNull();
  });

  it("6번: 연결 전이거나 백그라운드에서는 읽지 않는다", async () => {
    health.samples = {
      [MASS]: [{ quantity: 70, startDate: at("2026-12-07T07:00:00") }],
    };
    health.requestStatus = 2;
    health.allowed = true;
    await openBodyProfile();
    await reappear();
    expect(posted).toEqual([]);
    await act(async () => {
      for (const listener of [...appStateListeners]) listener("background");
    });
    expect(posted).toEqual([]);
  });

  it("이 기기에서 권한을 묻지 않았는데 연결 표시가 있으면(다른 기기 백업 등) 읽지 않고 기기 값을 지운다", async () => {
    files.set(
      "health-app.json",
      JSON.stringify({
        linked: true,
        lastNewAt: "2026-12-07T01:00:00.000Z",
        anchors: { weight: "3", fat: null },
        limitedNoticeShown: false,
      }),
    );
    health.requestStatus = 1;
    await openBodyProfile();
    await reappear();
    await screen.findByTestId("health-group-notLinked");
    expect(posted).toEqual([]);
  });

  it("5번: 빈 키 칸은 건강 앱의 최근 키로 채우고 설명 줄, 그대로 저장하면 heightSource health, 고치면 manual", async () => {
    health.requestStatus = 2;
    health.allowed = true;
    health.samples = {
      [HEIGHT]: [
        { quantity: 174.96, startDate: at("2026-03-02T09:00:00") },
        { quantity: 170, startDate: at("2025-03-02T09:00:00") },
      ],
    };
    files.set(
      "health-app.json",
      JSON.stringify({ linked: true, lastNewAt: null, anchors: {} }),
    );
    await openBodyProfile();
    await fireEvent.press(
      await screen.findByRole("button", { name: "몸 정보 넣기" }),
    );
    await screen.findByTestId("body-input-screen");
    expect(
      await screen.findByText(
        "건강 앱의 키입니다 (3.2(월) 기록). 고치지 않고 저장하면 건강 앱 값으로 남아 AI로 보내지 않습니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("body-height").props.value).toBe("175.0");
    expect(screen.getByLabelText("키, 건강 앱에서 채움")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByTestId("body-height"), "176.0");
    expect(screen.queryByTestId("body-height-health-note")).toBeNull();
  });
});

describe("51.6 건강 앱 키의 저장 출처 (331행)", () => {
  it("채운 키를 고치지 않으면 heightSource health, 고치면 manual, 칸에 값이 있으면 채우지 않는다", () => {
    const { draftFromRead, withHealthHeight, bodyOf } = jest.requireActual<
      typeof import("../body-profile/body-input-draft")
    >("../body-profile/body-input-draft");
    const empty = draftFromRead(
      { profile: null, currentWeight: null, staleWeight: null },
      [],
      TODAY,
    );
    const filled = withHealthHeight(empty, {
      heightCm: 175,
      date: "2026-03-02",
    });
    expect(filled.heightCm).toBe("175.0");
    expect(bodyOf(filled).heightSource).toBe("health");
    expect(
      bodyOf({ ...filled, heightCm: "176.0", heightEdited: true }).heightSource,
    ).toBe("manual");
    const typed = { ...empty, heightCm: "180.0", heightEdited: true };
    expect(withHealthHeight(typed, { heightCm: 175, date: "2026-03-02" })).toBe(
      typed,
    );
  });
});
