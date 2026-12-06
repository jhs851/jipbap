import { beforeEach, describe, expect, it, vi } from "vitest";
import { countBodyRows } from "../../../data/testing/body-rows.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
} from "../../../data/testing/route-test-database.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

// B3-41 몸 정보·몸무게 기록 주소 (docs/api-v3.md 8.5·8.6): 응답 모양, ① 없음 403, 주소·본문 모양 400, 두 사용자 섞임(7번).
// 칸 검사·목표·기초대사량의 자세한 경계는 data/body-profile.b3-41.test.ts. 버전 모듈은 B3-40 주소 테스트처럼 바꿔 끼운다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

vi.mock("../../../domain/body-consent-versions.ts", () => ({
  BODY_STORAGE_CONSENT_VERSIONS: ["v1"],
  BODY_AI_CONSENT_VERSIONS: ["v1"],
  BODY_CONSENT_E2E_VERSION: "e2e-test",
  BODY_STORAGE_CONSENT_VERSION: "v1",
  BODY_AI_CONSENT_VERSION: "v1",
}));

const profileRoute = await import("./route.ts");
const listRoute = await import("../weight-records/route.ts");
const recordRoute = await import("../weight-records/[date]/route.ts");
const storageRoute = await import("../me/body-storage-consent/route.ts");

const TODAY = "2026-12-07";
const test = setUpRouteTestDatabase({ today: TODAY });

const as = (user?: RouteTestUser): Record<string, string> =>
  user === undefined ? {} : { cookie: user.cookie };

const EXAMPLE_GA = {
  birthYear: 1991,
  sex: "male",
  heightCm: 175,
  weightKg: 75,
  activity: "sedentary",
  strengthTraining: true,
  goalKind: "lose",
  goalAmountKg: 5,
  goalWeeks: 13,
};

const agree = (user?: RouteTestUser) =>
  storageRoute.POST(
    jsonRequest(
      "POST",
      "/api/me/body-storage-consent",
      { version: "v1" },
      as(user),
    ),
  );
const getProfile = (user?: RouteTestUser) =>
  profileRoute.GET(apiRequest("GET", "/api/body-profile", as(user)));
const putProfile = (body: unknown, user?: RouteTestUser) =>
  profileRoute.PUT(jsonRequest("PUT", "/api/body-profile", body, as(user)));
const listRecords = (user?: RouteTestUser) =>
  listRoute.GET(apiRequest("GET", "/api/weight-records", as(user)));
const putRecord = (date: string, body: unknown, user?: RouteTestUser) =>
  recordRoute.PUT(
    jsonRequest("PUT", `/api/weight-records/${date}`, body, as(user)),
    routeParams({ date }),
  );
const deleteRecord = (date: string, user?: RouteTestUser) =>
  recordRoute.DELETE(
    apiRequest("DELETE", `/api/weight-records/${date}`, as(user)),
    routeParams({ date }),
  );

async function expectStatus(
  response: Promise<Response>,
  status: number,
  body: unknown,
) {
  const result = await response;
  expect(result.status).toBe(status);
  expect(await result.json()).toEqual(body);
}

let other: RouteTestUser;

beforeEach(async () => {
  other = await test.signUpApprovedUser("body-other@example.com");
});

describe("B3-41 1·3번: 저장·읽기 응답 모양", () => {
  it("① 동의 → PUT 몸 정보 → GET에 몸 정보·지금 몸무게, 몸무게 목록에 오늘 직접 줄", async () => {
    await expectStatus(agree(), 200, { ok: true });
    await expectStatus(putProfile(EXAMPLE_GA), 200, { ok: true });
    await expectStatus(getProfile(), 200, {
      ok: true,
      view: {
        profile: {
          birthYear: 1991,
          sex: "male",
          heightCm: 175,
          heightSource: "manual",
          activity: "sedentary",
          strengthTraining: true,
          goalKind: "lose",
          goalAmountKg: 5,
          goalWeeks: 13,
          goalSetOn: TODAY,
          goalTargetWeightKg: 70,
          goalTargetDate: "2027-03-08",
          bmrKcal: null,
          bmrMeasuredOn: null,
          bmrWeightKg: null,
        },
        currentWeight: { date: TODAY, weightKg: 75, source: "manual" },
        staleWeight: null,
      },
    });
    await expectStatus(listRecords(), 200, {
      ok: true,
      view: [
        {
          date: TODAY,
          weightKg: 75,
          skeletalMuscleKg: null,
          bodyFatPct: null,
          source: "manual",
        },
      ],
    });
  });

  it("칸 오류는 200 invalid_input + errors", async () => {
    await agree();
    await expectStatus(putProfile({ ...EXAMPLE_GA, heightCm: 250.1 }), 200, {
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "heightCm", code: "out_of_range" }],
    });
    await expectStatus(putRecord("2026-12-08", { weightKg: 72.4 }), 200, {
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "date", code: "future_date" }],
    });
  });
});

describe("B3-41 4번: 몸무게 기록 주소", () => {
  it("같은 날 다시 넣으면 줄이 하나, 고치기·지우기, 최신순", async () => {
    await agree();
    await expectStatus(putRecord(TODAY, { weightKg: 72.4 }), 200, {
      ok: true,
    });
    await expectStatus(
      putRecord(TODAY, { weightKg: 72, skeletalMuscleKg: 31.5 }),
      200,
      { ok: true },
    );
    await putRecord("2026-12-01", { weightKg: 73 });
    const listed = await (await listRecords()).json();
    expect(listed.view).toEqual([
      {
        date: TODAY,
        weightKg: 72,
        skeletalMuscleKg: 31.5,
        bodyFatPct: null,
        source: "manual",
      },
      {
        date: "2026-12-01",
        weightKg: 73,
        skeletalMuscleKg: null,
        bodyFatPct: null,
        source: "manual",
      },
    ]);
    await expectStatus(deleteRecord(TODAY), 200, { ok: true });
    expect((await (await listRecords()).json()).view).toHaveLength(1);
  });

  it("날짜 모양이 틀리면 400 invalid_input (넣기·지우기 모두)", async () => {
    await agree();
    for (const date of ["2026-13-01", "abc", "2026-2-1", "2026-02-30"]) {
      await expectStatus(putRecord(date, { weightKg: 72 }), 400, {
        ok: false,
        reason: "invalid_input",
      });
      await expectStatus(deleteRecord(date), 400, {
        ok: false,
        reason: "invalid_input",
      });
    }
  });

  it("본문이 객체가 아니면 400 invalid_input", async () => {
    await agree();
    await expectStatus(putProfile([1, 2]), 400, {
      ok: false,
      reason: "invalid_input",
    });
    await expectStatus(putRecord(TODAY, "72"), 400, {
      ok: false,
      reason: "invalid_input",
    });
  });
});

describe("B3-41 5번: 몸무게 기록을 모두 지우면 지금 몸무게가 없다", () => {
  it("currentWeight가 null", async () => {
    await agree();
    await putProfile(EXAMPLE_GA);
    await deleteRecord(TODAY);
    const body = await (await getProfile()).json();
    expect(body.view.currentWeight).toBeNull();
    expect(body.view.profile).not.toBeNull();
  });
});

describe("B3-41 6번: ① 없음이면 저장 주소는 403 body_consent_required, 읽기는 빈 값", () => {
  it("몸 정보·몸무게 저장 403, 아무것도 남지 않는다", async () => {
    const rejected = { ok: false, reason: "body_consent_required" };
    await expectStatus(putProfile(EXAMPLE_GA), 403, rejected);
    await expectStatus(putRecord(TODAY, { weightKg: 72 }), 403, rejected);
    expect(await countBodyRows(test.db, test.userId)).toEqual({
      profiles: 0,
      weights: 0,
    });
    await expectStatus(getProfile(), 200, {
      ok: true,
      view: { profile: null, currentWeight: null, staleWeight: null },
    });
    await expectStatus(listRecords(), 200, { ok: true, view: [] });
  });

  it("① 거둔 뒤에도 403", async () => {
    await agree();
    await putProfile(EXAMPLE_GA);
    await storageRoute.DELETE(
      apiRequest("DELETE", "/api/me/body-storage-consent"),
    );
    await expectStatus(putProfile(EXAMPLE_GA), 403, {
      ok: false,
      reason: "body_consent_required",
    });
  });
});

describe("B3-41 7번: Y의 세션으로 X의 몸 정보·몸무게 기록 읽기·바꾸기·지우기는 닿지 않는다", () => {
  it("Y는 X의 것을 읽지 못하고, Y의 넣기·지우기는 X의 것을 바꾸지 않는다", async () => {
    // X = 기본 계정, Y = other
    await agree();
    await putProfile(EXAMPLE_GA);
    await putRecord("2026-12-01", { weightKg: 76 });

    // Y: ① 없이 읽기 → 빈 값, 쓰기 → 403
    await expectStatus(getProfile(other), 200, {
      ok: true,
      view: { profile: null, currentWeight: null, staleWeight: null },
    });
    await expectStatus(listRecords(other), 200, { ok: true, view: [] });
    await expectStatus(putRecord(TODAY, { weightKg: 90 }, other), 403, {
      ok: false,
      reason: "body_consent_required",
    });
    // Y: X와 같은 날짜를 지움 → ok이지만 X의 줄은 그대로
    await expectStatus(deleteRecord("2026-12-01", other), 200, { ok: true });

    // Y가 ①에 동의하고 자기 것을 저장해도 X는 그대로
    await agree(other);
    await putProfile({ ...EXAMPLE_GA, birthYear: 1980, weightKg: 90 }, other);
    await putRecord("2026-12-01", { weightKg: 91 }, other);
    await deleteRecord(TODAY, other);

    const x = await (await getProfile()).json();
    expect(x.view.profile.birthYear).toBe(1991);
    expect(x.view.currentWeight).toEqual({
      date: TODAY,
      weightKg: 75,
      source: "manual",
    });
    expect(
      (await (await listRecords()).json()).view.map(
        (row: { date: string; weightKg: number }) => [row.date, row.weightKg],
      ),
    ).toEqual([
      [TODAY, 75],
      ["2026-12-01", 76],
    ]);
    expect(await countBodyRows(test.db, other.userId)).toEqual({
      profiles: 1,
      weights: 1,
    });
  });
});
