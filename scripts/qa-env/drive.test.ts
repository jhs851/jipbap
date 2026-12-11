import { describe, expect, it } from "vitest";
import { parseSteps } from "./drive.ts";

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
