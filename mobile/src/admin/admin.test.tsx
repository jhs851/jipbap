import * as Haptics from "expo-haptics";
import { act, fireEvent, screen, within } from "expo-router/testing-library";
import { Alert, type AlertButton } from "react-native";
import { renderAppWithBar } from "../assistant/testing/render-app-with-bar";
import { resetSecureStore } from "../assistant/testing/secure-store-mock";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import {
  type AdminFake,
  applicant,
  createAdminFake,
  installAdminFake,
} from "./testing/admin-fake";

// F3-06·F3-07 (design-v3 32장). 관리자 API(B3-12·14·19)는 가짜 서버로 본다.

jest.mock("expo-file-system", () => ({
  File: class {
    get exists() {
      return false;
    }
    create() {}
    textSync() {
      return "";
    }
    writeSync() {}
  },
  Paths: { document: "doc" },
}));
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: {
    symbols: false,
    expoUi: false,
    secureStore: true,
    clipboard: true,
  },
}));
jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn(async () => true),
}));
jest.mock("expo-secure-store", () =>
  jest.requireActual("../assistant/testing/secure-store-mock"),
);
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));
jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
}));

let server: FakeServer;
let fake: AdminFake;
let alert: jest.SpiedFunction<typeof Alert.alert>;

beforeEach(() => {
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  resetSecureStore();
  server = createFakeServer("2026-12-06");
  installFakeServer(server);
  fake = createAdminFake();
  jest.mocked(Haptics.notificationAsync).mockClear();
});

afterEach(() => alert.mockRestore());

async function openSettings() {
  installAdminFake(fake, server);
  await renderAppWithBar("/settings");
  await act(async () => {});
  return screen.findByTestId("settings-account-row");
}

async function openAdmin() {
  await openSettings();
  await fireEvent.press(await screen.findByTestId("settings-admin-row"));
  return screen.findByTestId("admin-applicants", {}, { timeout: 3000 });
}

async function pressAlertButton(text: string) {
  const buttons = (alert.mock.calls.at(-1)?.[2] ?? []) as AlertButton[];
  await act(async () => buttons.find((b) => b.text === text)?.onPress?.());
}

describe("F3-06 1번 설정의 사용자 관리 칸", () => {
  it("심바 계정: 칸과 대기 수 (신청 2)", async () => {
    fake.applicants = [applicant("a1", "민지"), applicant("a2", "준호")];
    await openSettings();
    expect(
      await screen.findByLabelText("사용자 관리, 기다리는 신청 2건"),
    ).toBeOnTheScreen();
    expect(screen.getByText("신청 2")).toBeOnTheScreen();
  });

  it("대기 0이면 숫자 없이 화살표만", async () => {
    await openSettings();
    expect(await screen.findByLabelText("사용자 관리")).toBeOnTheScreen();
    expect(screen.queryByText(/^신청 \d/)).toBeNull();
  });

  it("심바가 아닌 계정에는 칸이 없다", async () => {
    server.me = { ...server.me, role: "user" };
    await openSettings();
    expect(screen.queryByTestId("settings-admin-row")).toBeNull();
  });
});

describe("F3-06 2·4번 승인·거절, 빈 화면", () => {
  it("승인 → 확인: 목록에서 빠지고 사용자 목록에 AI 꺼짐으로, 완료 문구, 대기 수 1", async () => {
    fake.applicants = [applicant("a1", "민지"), applicant("a2", "준호")];
    await openAdmin();
    expect(screen.getByText("신청 2")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "민지 승인" }));
    expect(alert.mock.calls.at(-1)?.[0]).toBe("민지님을 승인할까요?");
    await pressAlertButton("승인");

    expect(await screen.findByText("민지님을 승인했습니다.")).toBeOnTheScreen();
    expect(screen.getByText("신청 1")).toBeOnTheScreen();
    const minji = screen
      .getAllByTestId("admin-user")
      .find((group) => within(group).queryByText("민지") !== null);
    expect(minji).toBeDefined();
    expect(
      within(minji as never).getByRole("switch", { name: "민지 AI" }),
    ).toHaveProp("value", false);
    expect(server.me.pendingApplicants).toBe(1);
  });

  it("거절 확인 창에서 취소하면 그대로, 거절하면 빠진다", async () => {
    fake.applicants = [applicant("a1", "민지")];
    await openAdmin();
    await fireEvent.press(screen.getByRole("button", { name: "민지 거절" }));
    expect(alert.mock.calls.at(-1)?.[0]).toBe("민지님의 신청을 거절할까요?");
    await pressAlertButton("취소");
    expect(fake.writes).toEqual([]);

    await fireEvent.press(screen.getByRole("button", { name: "민지 거절" }));
    await pressAlertButton("거절");
    expect(
      await screen.findByText("민지님의 신청을 거절하고 지웠습니다."),
    ).toBeOnTheScreen();
    expect(
      await screen.findByText("기다리는 신청이 없습니다."),
    ).toBeOnTheScreen();
  });
});

describe("F3-06 3번 오프라인에서 승인", () => {
  it("승인된 것처럼 보이지 않고 실패 문구, 진동 error", async () => {
    fake.applicants = [applicant("a1", "민지")];
    fake.offline = "POST approve";
    await openAdmin();
    await fireEvent.press(screen.getByRole("button", { name: "민지 승인" }));
    await pressAlertButton("승인");

    expect(
      await screen.findByText(
        "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "민지 승인" })).toBeOnTheScreen();
    expect(jest.mocked(Haptics.notificationAsync)).toHaveBeenLastCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });
});

describe("F3-07 사용자 목록", () => {
  beforeEach(() => {
    fake.users = [
      ...fake.users,
      {
        userId: "u2",
        name: "민지",
        approvedAt: "2026-12-01T01:00:00.000Z",
        aiEnabled: false,
        autoCartEnabled: false,
        hasPassword: true,
        isSelf: false,
        aiThisMonth: { calls: 0, approxUsd: 0 },
      },
      {
        userId: "u3",
        name: "준호",
        approvedAt: "2026-12-01T02:00:00.000Z",
        aiEnabled: true,
        autoCartEnabled: false,
        hasPassword: false,
        isSelf: false,
        aiThisMonth: { calls: 3, approxUsd: 0.004 },
      },
    ];
  });

  it("6·3·5번 심바(나)는 맨 위·AI 켜짐 값·임시 비밀번호 없음, 사용량, 내보내기 단추 없음", async () => {
    await openAdmin();
    const groups = screen.getAllByTestId("admin-user");
    const simba = within(groups[0] as never);
    expect(simba.getByText("심바 (나)")).toBeOnTheScreen();
    // 자기 AI는 스위치 없이 값만. 자동 담기 스위치는 자기 줄에도 있다 (F3-42 2번)
    expect(simba.queryByRole("switch", { name: "심바 AI" })).toBeNull();
    expect(simba.getByLabelText("AI, 켜짐")).toBeOnTheScreen();
    expect(
      simba.getByRole("switch", { name: "심바 쿠팡 자동 담기" }),
    ).toBeOnTheScreen();
    expect(simba.queryByText("임시 비밀번호 만들기")).toBeNull();
    expect(simba.getByText("12회 · 약 $0.34")).toBeOnTheScreen();

    const minji = within(groups[1] as never);
    expect(minji.getByText("0회")).toBeOnTheScreen();
    expect(minji.getByText("임시 비밀번호 만들기")).toBeOnTheScreen();
    const junho = within(groups[2] as never);
    expect(junho.getByText("3회 · $0.01 미만")).toBeOnTheScreen();
    // Apple·Google로만 들어온 사람에게는 임시 비밀번호가 없다
    expect(junho.queryByText("임시 비밀번호 만들기")).toBeNull();
    expect(screen.queryByText(/내보내기|승인 거두기/)).toBeNull();
  });

  it("1번 AI 켜기: 확인에서 취소하면 꺼짐 그대로, 켜기면 켜짐", async () => {
    await openAdmin();
    const toggle = () => screen.getByRole("switch", { name: "민지 AI" });
    await fireEvent(toggle(), "valueChange", true);
    expect(alert.mock.calls.at(-1)?.[0]).toBe("민지님에게 AI를 켤까요?");
    await pressAlertButton("취소");
    expect(toggle()).toHaveProp("value", false);
    expect(fake.writes).toEqual([]);

    await fireEvent(toggle(), "valueChange", true);
    await pressAlertButton("켜기");
    expect(fake.writes).toEqual(["PUT /api/admin/users/u2/features"]);
    await act(async () => {});
    expect(toggle()).toHaveProp("value", true);
  });

  it("2번 바꾸는 중 실패(오프라인): 스위치가 원래 자리로, 실패 문구", async () => {
    fake.offline = "PUT features";
    await openAdmin();
    await fireEvent(
      screen.getByRole("switch", { name: "준호 AI" }),
      "valueChange",
      false,
    );
    expect(
      await screen.findByText(
        "서버에 연결하지 못해 바꾸지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole("switch", { name: "준호 AI" })).toHaveProp(
      "value",
      true,
    );
  });

  it("F3-42 1번 자동 담기 켜기: 다른 사람 문구로 확인, 취소면 그대로, 켜기면 autoCartEnabled가 바뀌고 다시 열어도 켜짐", async () => {
    await openAdmin();
    const toggle = () =>
      screen.getByRole("switch", { name: "민지 쿠팡 자동 담기" });
    await fireEvent(toggle(), "valueChange", true);
    expect(alert.mock.calls.at(-1)?.[0]).toBe(
      "민지님에게 쿠팡 자동 담기를 켤까요?",
    );
    expect(alert.mock.calls.at(-1)?.[1]).toMatch(
      /^켜면 이 사람의 집밥 앱이 앱 안 쿠팡 화면에서/,
    );
    await pressAlertButton("취소");
    expect(toggle()).toHaveProp("value", false);
    expect(fake.writes).toEqual([]);

    await fireEvent(toggle(), "valueChange", true);
    await pressAlertButton("켜기");
    expect(fake.writes).toEqual(["PUT /api/admin/users/u2/features"]);
    expect(fake.users.find((u) => u.userId === "u2")?.autoCartEnabled).toBe(
      true,
    );
    await act(async () => {});
    expect(toggle()).toHaveProp("value", true);
  });

  it("F3-42 2번 자기 줄: 켤 때 내 문구로 확인, 끌 때는 확인 없이 바로 꺼짐", async () => {
    fake.users = fake.users.map((u) =>
      u.isSelf ? { ...u, autoCartEnabled: false } : u,
    );
    await openAdmin();
    const toggle = () =>
      screen.getByRole("switch", { name: "심바 쿠팡 자동 담기" });
    await fireEvent(toggle(), "valueChange", true);
    expect(alert.mock.calls.at(-1)?.[0]).toBe("내 쿠팡 자동 담기를 켤까요?");
    await pressAlertButton("켜기");
    await act(async () => {});
    expect(toggle()).toHaveProp("value", true);

    const alerts = alert.mock.calls.length;
    await fireEvent(toggle(), "valueChange", false);
    await act(async () => {});
    expect(alert.mock.calls.length).toBe(alerts);
    expect(fake.users.find((u) => u.isSelf)?.autoCartEnabled).toBe(false);
    expect(toggle()).toHaveProp("value", false);
  });

  it("F3-42 1번 실패(오프라인): 자동 담기 스위치가 원래 자리로, 실패 문구", async () => {
    fake.offline = "PUT features";
    await openAdmin();
    await fireEvent(
      screen.getByRole("switch", { name: "민지 쿠팡 자동 담기" }),
      "valueChange",
      true,
    );
    await pressAlertButton("켜기");
    expect(
      await screen.findByText(
        "서버에 연결하지 못해 바꾸지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("switch", { name: "민지 쿠팡 자동 담기" }),
    ).toHaveProp("value", false);
  });

  it("4번 임시 비밀번호: 확인 → 시트에 한 번 보이고 복사, 닫으면 완료 문구이고 다시 볼 수 없다", async () => {
    await openAdmin();
    await fireEvent.press(screen.getByText("임시 비밀번호 만들기"));
    expect(alert.mock.calls.at(-1)?.[0]).toBe(
      "민지님의 임시 비밀번호를 만들까요?",
    );
    await pressAlertButton("만들기");

    const sheet = within(await screen.findByTestId("temporary-password-sheet"));
    expect(sheet.getByText("ABCD-EFGH-JK")).toBeOnTheScreen();
    await fireEvent.press(sheet.getByRole("button", { name: "복사" }));
    expect(
      jest.requireMock<{ setStringAsync: jest.Mock }>("expo-clipboard")
        .setStringAsync,
    ).toHaveBeenCalledWith("ABCD-EFGH-JK");
    await fireEvent.press(sheet.getByRole("button", { name: "닫기" }));

    expect(
      await screen.findByText(
        /^임시 비밀번호를 만들었습니다\. .+까지 쓸 수 있습니다\.$/,
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText("ABCD-EFGH-JK")).toBeNull();
  });
});
