import { describe, expect, it } from "vitest";
import { deviceUdidOf, parseSteps } from "./drive.ts";

// B3-61 1번: QA3-01 drive.zsh 순서(DB → 서버 오늘 12-06 → 준비 → 서버 오늘 12-08 → 앱 흐름 → 지우기)를 단계로 적을 수 있다.

describe("parseSteps", () => {
  it("drive.zsh와 같은 순서를 읽는다", () => {
    expect(
      parseSteps([
        "db",
        "server=2026-12-06",
        "setup",
        "server=2026-12-08,ai=e2e/ai-scripts/qa3-01.json",
        "app=/tmp/app.app",
        "maestro=x-then-out.yaml",
        "run=echo 위젯",
        "maestro=y-in.yaml",
        "delete",
      ]),
    ).toEqual([
      { kind: "db" },
      { kind: "server", today: "2026-12-06", aiScript: null },
      { kind: "setup" },
      {
        kind: "server",
        today: "2026-12-08",
        aiScript: "e2e/ai-scripts/qa3-01.json",
      },
      { kind: "app", path: "/tmp/app.app" },
      { kind: "maestro", flow: "x-then-out.yaml" },
      { kind: "run", command: "echo 위젯" },
      { kind: "maestro", flow: "y-in.yaml" },
      { kind: "delete" },
    ]);
  });

  it.each([
    "server=12-06",
    "server=2026-12-06,key=1",
    "maestro=",
    "deploy",
    "db=prod",
  ])("%s 는 모르는 단계다", (arg) => {
    expect(parseSteps([arg])).toEqual({ unknown: arg });
  });
});

// C-35: maestro= 단계가 기기 이름을 UDID로 바꾼다 (mobile/scripts/maestro.sh와 같은 규칙)
describe("deviceUdidOf", () => {
  const SE_26 = "11111111-2222-3333-4444-555555555555";
  const SE_17 = "AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE";
  const SE_174 = "99999999-8888-7777-6666-555555555555";
  const list = JSON.stringify({
    devices: {
      "com.apple.CoreSimulator.SimRuntime.iOS-17-0": [
        { name: "iPhone SE (3rd generation)", udid: SE_17 },
      ],
      "com.apple.CoreSimulator.SimRuntime.iOS-26-3": [
        { name: "iPhone SE (3rd generation) 26.3", udid: SE_26 },
        {
          name: "iPhone 17 Pro Max",
          udid: "00000000-0000-0000-0000-000000000001",
        },
      ],
      "com.apple.CoreSimulator.SimRuntime.iOS-17-4": [
        { name: "iPhone SE (3rd generation)", udid: SE_174 },
      ],
      "com.apple.CoreSimulator.SimRuntime.watchOS-9-0": [
        {
          name: "iPhone SE (3rd generation)",
          udid: "00000000-0000-0000-0000-000000000002",
        },
      ],
    },
  });

  it('기본 이름은 가장 새 iOS 런타임의 "… 26.3" 기기다 (옛 런타임의 같은 이름이 아니라)', () => {
    expect(deviceUdidOf("iPhone SE (3rd generation)", list)).toBe(SE_26);
  });

  it("이름이 정확히 같은 기기도 찾는다", () => {
    expect(deviceUdidOf("iPhone 17 Pro Max", list)).toBe(
      "00000000-0000-0000-0000-000000000001",
    );
  });

  it("UDID는 그대로 둔다", () => {
    expect(deviceUdidOf(SE_17, list)).toBe(SE_17);
  });

  it("없는 이름은 null", () => {
    expect(deviceUdidOf("iPad Air", list)).toBeNull();
  });
});
