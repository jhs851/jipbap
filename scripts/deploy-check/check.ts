/**
 * 배포 전후 점검 목록 (B2-24 6번: 웹 화면 걷어내기 전후, 그 밖의 배포에도 쓴다). 운영(또는 다른 주소)의 앱용 API·예약 작업·AI 입구를
 * 차례로 부르고 결과를 JSON으로 남긴다. 두 번 돌려 비교하면 배포가 무엇을 바꿨는지 본다.
 *
 *   node scripts/deploy-check/check.ts [--base https://jipbap.vercel.app] --out before.json
 *   node scripts/deploy-check/check.ts --out after.json --compare before.json
 *   node scripts/deploy-check/check.ts --out <임시 파일> --strict      (GitHub Actions의 verify 작업)
 *
 * --strict: 상태 코드가 항목마다 정해 둔 값(expect, 없으면 200)과 다르거나 noindex가 없으면 종료 코드 1.
 *   비교 없이 한 번만 돌려 배포가 정상인지 본다. 응답 본문은 --out 파일에만 남고 출력하지 않는다 (운영 데이터).
 *
 * - **읽기만 한다.** 운영 데이터를 바꾸는 요청(저장·체크·새로 짜기 등)은 부르지 않는다. 쓰기 경로는 주소 모양 거절(400)만 본다.
 * - AI는 부르지 않는다: 대화 입력은 잠금을 풀지 않은 요청이 403 ai_locked인지만 본다(AI 서비스에 닿지 않는다).
 * - 예약 작업은 비밀 값 없이 불러 401로 막히는지만 본다. Vercel에 등록·실행된 기록은 대시보드에서 본다 (README 5-4).
 * - 모든 응답에 검색 엔진 제외(X-Robots-Tag: noindex)가 있는지 본다 (SPEC 8장, B2-24 5번).
 * - 비교는 같은 날(한국 날짜) 돌린 두 결과에서 의미가 있다. 날짜가 다르면 날짜에 따라 바뀌는 칸이 달라진다.
 * - v3 로그인 (docs/v3-auth-design.md 4·5장): 세션 없는 앱용 API는 마이그레이션 B 전(전환 전 모드)에는 v2처럼 200이고,
 *   B 뒤(전환 뒤 모드)에는 401 unauthenticated다. 어느 쪽을 기대할지는 서버 응답이 아니라 이 커밋의 마이그레이션 목록으로 정한다
 *   (B의 태그에 `multi_user`가 든다, B3-07). 서버가 잘못해 모두 401을 돌려도 B 전이면 점검이 실패하도록.
 *   B 뒤에는 "세션 없이는 막힌다"를 본다. 세션을 실은 점검은 하지 않는다 (운영 계정의 비밀 값을 CI에 두지 않는다).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

type Probe = {
  name: string;
  method: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  body?: unknown;
  /** 정상일 때의 상태 코드. 없으면 200 (--strict가 본다). */
  expect?: number;
  /** 세션 없이 열리는 주소(설계 5장: 오늘, 보여줄 주, 예약 작업, 웹 글)면 true. 아니면 B 뒤에 401을 기대한다. */
  public?: boolean;
};

type Outcome = {
  name: string;
  method: string;
  path: string;
  status: number;
  expected: number;
  noindex: boolean;
  /** JSON이면 그 값, 아니면 앞 200자. */
  body: unknown;
};

function arg(name: string): string | undefined {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
}

const base = (arg("base") ?? "https://jipbap.vercel.app").replace(/\/$/, "");
const out = arg("out") ?? "deploy-check.json";
const compareWith = arg("compare");

/** 이 커밋에 마이그레이션 B(전환 뒤 모드로 바꾸는 것)가 들었는가. 저장소 맨 위에서 실행한다. */
const afterMigrationB = (
  JSON.parse(
    readFileSync(
      resolve(process.cwd(), "db/migrations/meta/_journal.json"),
      "utf8",
    ),
  ) as { entries: { tag: string }[] }
).entries.some((entry) => entry.tag.includes("multi_user"));

async function call(probe: Probe): Promise<Outcome> {
  const response = await fetch(`${base}${probe.path}`, {
    method: probe.method,
    headers:
      probe.body === undefined
        ? { "X-Jipbap-Client": "deploy-check" }
        : {
            "Content-Type": "application/json",
            "X-Jipbap-Client": "deploy-check",
          },
    body: probe.body === undefined ? undefined : JSON.stringify(probe.body),
    redirect: "manual",
  });
  const text = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = text.slice(0, 200);
  }
  return {
    name: probe.name,
    method: probe.method,
    path: probe.path,
    status: response.status,
    expected:
      afterMigrationB && probe.public !== true ? 401 : (probe.expect ?? 200),
    noindex: (response.headers.get("x-robots-tag") ?? "").includes("noindex"),
    body,
  };
}

/** 오늘 응답으로 이번 주·다음 주를 정하고, 레시피·재료 id는 목록에서 고른다 (운영 데이터에 맞춘다). */
async function probes(): Promise<Probe[]> {
  const today = (
    await call({ name: "today", method: "GET", path: "/api/today" })
  ).body as { weekStart?: string };
  const thisWeek = today.weekStart ?? "2026-11-30";
  const [y, m, d] = thisWeek.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 7)).toISOString().slice(0, 10);
  const recipes = (
    await call({ name: "recipes", method: "GET", path: "/api/recipes" })
  ).body as { view?: { groups?: { recipes: { id: number }[] }[] } };
  const firstRecipe = recipes.view?.groups?.[0]?.recipes[0]?.id ?? 1;
  const ingredients = (
    await call({ name: "ingredients", method: "GET", path: "/api/ingredients" })
  ).body as { view?: { id: number; name: string }[] };
  const idOf = (name: string) =>
    ingredients.view?.find((ingredient) => ingredient.name === name)?.id ?? 0;

  return [
    { name: "오늘", method: "GET", path: "/api/today", public: true },
    {
      name: "보여줄 주",
      method: "GET",
      path: "/api/week-to-show",
      public: true,
    },
    {
      name: "내 상태 (세션 없이 → 401, 모드와 상관없음)",
      method: "GET",
      path: "/api/me",
      expect: 401,
    },
    {
      name: "이번 주 식단",
      method: "GET",
      path: `/api/weeks/${thisWeek}/plan`,
    },
    { name: "다음 주 식단", method: "GET", path: `/api/weeks/${next}/plan` },
    {
      name: "이번 주 장보기",
      method: "GET",
      path: `/api/weeks/${thisWeek}/shopping-list`,
    },
    {
      name: "다음 주 장보기",
      method: "GET",
      path: `/api/weeks/${next}/shopping-list`,
    },
    {
      name: "다음 주 기억해 둔 일정",
      method: "GET",
      path: `/api/weeks/${next}/remembered-meals`,
    },
    { name: "레시피 목록", method: "GET", path: "/api/recipes" },
    { name: "레시피 하나", method: "GET", path: `/api/recipes/${firstRecipe}` },
    { name: "재료 목록", method: "GET", path: "/api/ingredients" },
    { name: "설정", method: "GET", path: "/api/settings" },
    { name: "상시 재고", method: "GET", path: "/api/staples" },
    {
      name: "재료로 계산 (저장 없음, AI 없음)",
      method: "POST",
      path: "/api/recipes/nutrition-estimate",
      body: {
        ingredients: [
          { kind: "existing", ingredientId: idOf("등심"), amount: 200 },
          { kind: "existing", ingredientId: idOf("현미밥"), amount: 1 },
          { kind: "existing", ingredientId: idOf("김치"), amount: null },
        ],
      },
    },
    {
      name: "AI 잠금 상태 (값 없이)",
      method: "GET",
      path: "/api/ai-lock/status",
    },
    {
      name: "대화 입력 (잠금 안 풂 → 403, AI 안 부름)",
      expect: 403,
      method: "POST",
      path: "/api/assistant/proposals",
      body: { text: "점검", viewedWeek: thisWeek, selectedDay: null },
    },
    {
      name: "대화 적용 (잠금 안 풂 → 403)",
      expect: 403,
      method: "POST",
      path: "/api/assistant/proposals/apply",
      body: { lines: [] },
    },
    {
      name: "주 값이 틀림 → 400",
      method: "GET",
      path: "/api/weeks/abc/plan",
      expect: 400,
    },
    {
      name: "쓰기 주소 모양 거절 → 400 (저장 안 됨)",
      expect: 400,
      method: "PUT",
      path: "/api/meals/2026-02-30/lunch/out",
      body: { kind: "eat_out" },
    },
    {
      name: "DB 깨우기 예약 작업 (비밀 값 없이 → 401)",
      expect: 401,
      method: "GET",
      path: "/api/cron/wake-db",
      public: true,
    },
    {
      name: "일요일 초안 예약 작업 (비밀 값 없이 → 401)",
      expect: 401,
      method: "GET",
      path: "/api/cron/sunday-draft",
      public: true,
    },
    { name: "robots.txt", method: "GET", path: "/robots.txt", public: true },
    { name: "운영 주소 첫 화면", method: "GET", path: "/", public: true },
  ];
}

console.log(
  afterMigrationB
    ? "모드: 전환 뒤 (이 커밋에 마이그레이션 B가 있음) — 세션이 필요한 주소는 401을 기대"
    : "모드: 전환 전 (마이그레이션 B 없음) — 세션 없는 앱 경로는 v2처럼 200을 기대",
);
const results: Outcome[] = [];
for (const probe of await probes()) {
  results.push(await call(probe));
}
writeFileSync(
  out,
  `${JSON.stringify({ base, at: new Date().toISOString(), results }, null, 2)}\n`,
);

for (const result of results) {
  const ok =
    typeof result.body === "object" && result.body !== null
      ? String((result.body as { ok?: unknown }).ok ?? "")
      : "(글)";
  console.log(
    `${String(result.status).padEnd(4)} noindex=${result.noindex ? "있음" : "없음"} ok=${ok.padEnd(5)} ${result.method} ${result.path}  — ${result.name}`,
  );
}
const missingNoindex = results.filter((result) => !result.noindex);
console.log(
  missingNoindex.length === 0
    ? "검색 엔진 제외: 모든 응답에 있음"
    : `[주의] 검색 엔진 제외가 없는 응답: ${missingNoindex.map((r) => r.path).join(", ")}`,
);

if (compareWith !== undefined) {
  const before = JSON.parse(readFileSync(compareWith, "utf8")) as {
    results: Outcome[];
  };
  let differences = 0;
  for (const result of results) {
    const old = before.results.find(
      (other) => other.method === result.method && other.path === result.path,
    );
    if (old === undefined) {
      console.log(`[새로 생김] ${result.method} ${result.path}`);
      differences += 1;
      continue;
    }
    // 첫 화면은 걷어내기로 바뀌는 것이 정상이라 상태 코드와 noindex만 본다
    const sameBody =
      result.path === "/" ||
      JSON.stringify(old.body) === JSON.stringify(result.body);
    if (
      old.status !== result.status ||
      old.noindex !== result.noindex ||
      !sameBody
    ) {
      differences += 1;
      console.log(
        `[다름] ${result.method} ${result.path}: 상태 ${old.status} → ${result.status}${sameBody ? "" : ", 본문 다름"}`,
      );
    }
  }
  console.log(
    differences === 0
      ? `비교: ${compareWith}와 모두 같음 (첫 화면은 상태만 비교)`
      : `비교: 다른 곳 ${differences}개`,
  );
  process.exitCode = differences === 0 ? 0 : 1;
}

if (process.argv.includes("--strict")) {
  const unexpected = results.filter(
    (result) => result.status !== result.expected || !result.noindex,
  );
  for (const result of unexpected) {
    console.log(
      `[예상과 다름] ${result.method} ${result.path}: 상태 ${result.status} (기대 ${result.expected}), noindex ${result.noindex ? "있음" : "없음"}`,
    );
  }
  console.log(
    unexpected.length === 0
      ? "점검: 모든 항목이 기대한 상태 코드이고 noindex가 있음"
      : `점검: 예상과 다른 항목 ${unexpected.length}개`,
  );
  if (unexpected.length > 0) process.exitCode = 1;
}
