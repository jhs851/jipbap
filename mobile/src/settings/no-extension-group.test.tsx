import { act, screen } from "expo-router/testing-library";
import { renderAppWithBar } from "../assistant/testing/render-app-with-bar";
import { resetSecureStore } from "../assistant/testing/secure-store-mock";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";

// F3-45 3번 (라-4, design-v3 35장 머리 "삭제됨"): 설정에 확장 묶음이 없고, 앱 코드가 연결 코드·토큰 주소를 부르지 않는다.

// 앱 tsconfig에는 Node 타입이 없어 이 테스트가 쓰는 만큼만 적는다 (theme/haptic-audit.test.ts와 같다)
declare const __dirname: string;
const { readdirSync, readFileSync, statSync } = require("node:fs") as {
  readdirSync: (path: string) => string[];
  readFileSync: (path: string, encoding: "utf8") => string;
  statSync: (path: string) => { isDirectory: () => boolean };
};
const { join, relative } = require("node:path") as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
};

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
jest.mock("expo-secure-store", () =>
  jest.requireActual("../assistant/testing/secure-store-mock"),
);
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));

let server: FakeServer;

beforeEach(() => {
  resetSecureStore();
  server = createFakeServer("2026-12-06");
  installFakeServer(server);
});

async function openSettings() {
  await renderAppWithBar("/settings");
  await act(async () => {});
  await screen.findByTestId("settings-account-row");
  await screen.findByText("상시 재고 품목");
}

function expectNoExtensionGroup() {
  expect(screen.queryByText("쿠팡 PC 확장")).toBeNull();
  expect(screen.queryByText("확장 연결")).toBeNull();
  expect(screen.queryByTestId("settings-extension-row")).toBeNull();
  // 상시 재고 묶음 다음은 바로 알림 묶음 (35장 머리 2번)
  expect(screen.getByText("알림")).toBeOnTheScreen();
}

describe("F3-45 3번: 설정에 확장 묶음이 없다", () => {
  it("승인됐고 자동 담기가 켜진 계정(심바)", async () => {
    expect(server.me.autoCartEnabled).toBe(true);
    await openSettings();
    expectNoExtensionGroup();
  });

  it("자동 담기가 꺼진 계정", async () => {
    server.me = { ...server.me, autoCartEnabled: false };
    await openSettings();
    expectNoExtensionGroup();
  });
});

const SRC = join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)
      ? [path]
      : [];
  });
}

describe("F3-45 3번: 앱 코드가 확장 연결 코드·토큰 주소를 부르지 않는다", () => {
  it.each(["/api/extension/pairing-code", "/api/extension/token"])(
    "%s를 쓰는 파일 없음 (client 값과 상관없이)",
    (path) => {
      const found = sourceFiles(SRC)
        .filter((file) => readFileSync(file, "utf8").includes(path))
        .map((file) => relative(SRC, file));
      expect(found).toEqual([]);
    },
  );

  it("검사 대상에 앱 코드가 들어 있다 (빈 목록으로 통과하지 않음)", () => {
    expect(sourceFiles(SRC).map((file) => relative(SRC, file))).toContain(
      "settings/settings-screen.tsx",
    );
  });
});
