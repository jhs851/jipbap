/**
 * 두 계정 섞임 회귀 검사의 본문 (QA3-01, docs/qa-report-v3.md 2·3절. qa 스크립트를 옮긴 것).
 * 빌드한 Next 서버 + E2E용 로컬 DB(127.0.0.1:54329)에 앱과 같은 요청을 보낸다. 서버·DB는 run.ts가 띄운다.
 *
 * 계정: X = E2E 고정 계정(승인됨·관리자·AI 켜짐·자동 담기 켜짐, 심바 역할), Y = 이메일 신청 뒤 X가 승인한 사람,
 * Z = 신청만 한 사람(승인 대기). 확인 번호([1]~[9])는 QA3-01 인수 조건 번호다.
 *
 * - 서버의 오늘은 2026-12-06(일)이어야 한다(예약 작업 4번). 나머지 요청은 X-E2E-Today 2026-12-08(화)로 보낸다.
 * - 가짜 AI 대본은 run.ts가 임시 폴더에 복사해 준다. 이 검사가 실행 중에 줄을 더한다(X의 번호가 들어간 대본).
 * - 부른 주소를 모아 endpoints.ts의 "call" 주소를 모두 불렀는지 마지막에 확인한다.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { E2E_ACCOUNT } from "../../db/e2e/account.ts";
import { LOCAL_E2E_DATABASE_URL } from "../../db/e2e/local-target.ts";
import * as schema from "../../db/schema.ts";
import { TERMS_VERSION, type UserId } from "../../domain/account.ts";
import {
  AI_CONSENT_VERSION,
  AI_PHOTO_CONSENT_VERSIONS,
} from "../../domain/ai-consent.ts";
import { BODY_INFO_FEATURE } from "../../domain/assistant-body-action.ts";
import { CONVERSATION_FEATURE } from "../../domain/conversation.ts";
import { addDays } from "../../domain/date.ts";
import { ENDPOINTS, endpointKeyOf } from "./endpoints.ts";

/** recentMenuCountsOf가 `server-only`를 빈 모듈로 바꾸는 훅을 이미 걸었는가 (프로세스에 한 번만) */
let serverOnlyStubbed = false;

/** 서버를 띄울 때 줄 오늘 (예약 작업이 도는 일요일) */
export const SERVER_TODAY = "2026-12-06";

const W = "2026-12-07"; // X·Y 둘 다 식단이 있는 주
const W_NEXT = "2026-12-14"; // 기억해 둔 일정의 주 (식단 없음)
const W_XONLY = "2026-12-21"; // X만 식단이 있는 주
const TODAY = "2026-12-08"; // 화요일 (예약 작업 뒤의 요청 오늘)
const SHARED_IDEMPOTENCY_KEY = "qa3-01-shared-key-0001";
/** Y가 자기 몸 정보로 넣는 값 (X와 다른 해·몸무게) */
const Y_BODY_PROFILE = {
  birthYear: 1985,
  sex: "female",
  heightCm: 160,
  weightKg: 60,
  activity: "active",
  strengthTraining: false,
  goalKind: "maintain",
};
const X_WEIGHT_DATE = "2026-12-01"; // X만 몸무게 기록이 있는 날 (오늘 TODAY에도 몸 정보 저장으로 한 줄)
const X_HEALTH_DATE = "2026-11-30"; // X만 건강 앱 기록이 있는 날 (B3-46)
const X_DELETED_DATE = "2026-11-28"; // X가 건강 앱 줄을 지운 날 (B3-65). Y는 같은 날짜를 저장할 수 있어야 한다

const X_MARKERS = [
  "QA엑스레시피",
  "QA엑스전용재료",
  "QA엑스재료",
  "QA엑스싫어함",
  "QA엑스대화",
  "9100001",
  // 묶음 라 B3-55: X가 저장한 쿠팡 상품 이름
  "QA엑스쿠팡상품",
];
const Y_MARKERS = [
  "QA와이레시피",
  "QA와이재료",
  "QA와이싫어함",
  "QA와이대화",
  "9200002",
];

/** 사진 판독(C-34)에 보내는 아주 작은 JPEG 모양 (SOI·APP0·SOS·EOI). 서버는 그림을 풀지 않고 표시 구조만 본다 */
const TINY_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x07, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xda,
  0x00, 0x04, 0x01, 0x02, 0x11, 0x22, 0xff, 0xd9,
]).toString("base64");

type Json = unknown;
type Res = { status: number; json: Json };
export type Check = {
  c: string;
  name: string;
  pass: boolean;
  detail?: unknown;
};

export type MixingOptions = {
  /** 서버 주소 (예: http://127.0.0.1:3100) */
  base: string;
  /** 서버의 E2E_AI_SCRIPT와 같은 파일. 이 검사가 줄을 더한다 */
  aiScriptPath: string;
  /** 서버의 CRON_SECRET과 같은 값 */
  cronSecret: string;
};

class User {
  jar = new Map<string, string>();
  label: string;
  email: string;
  password: string;
  constructor(label: string, email: string, password: string) {
    this.label = label;
    this.email = email;
    this.password = password;
  }
  cookie(): string {
    return [...this.jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  take(response: Response) {
    for (const raw of response.headers.getSetCookie()) {
      const [pair] = raw.split(";");
      const at = pair.indexOf("=");
      const name = pair.slice(0, at);
      const value = pair.slice(at + 1);
      if (value === "" || /max-age=0/i.test(raw)) this.jar.delete(name);
      else this.jar.set(name, value);
    }
  }
}

const X_PASSWORD = E2E_ACCOUNT.password;
const Y_PASSWORD = "qa-y-password-1234"; // 개발 전용
const Z_PASSWORD = "qa-z-password-1234"; // 개발 전용

type Foreign = {
  recipes: Set<number>;
  ingredients: Set<number>;
  markers: string[];
};
type IdKind = "recipe" | "ingredient" | null;
type ShoppingItem = {
  ingredientId: number;
  name: string;
  haveAtHome: boolean;
  coupangProduct: { url: string; fillQuantity: number | null } | null;
};

type PlanMeal = {
  date: string;
  slot: string;
  kind: string;
  recipe: { id: number; name: string } | null;
  swapCandidates: { recipe: { id: number } }[];
  rating: string | null;
};
type Plan = null | {
  status: string;
  days: { date: string; meals: PlanMeal[] }[];
};
type Line = {
  preview: {
    action: Record<string, unknown>;
    basis: unknown;
    outcome: unknown;
  };
};

const okOf = (r: Res) => (r.json as { ok?: boolean }).ok === true;
const reasonOf = (r: Res) => (r.json as { reason?: string }).reason;

/** 응답 안의 남의 레시피·재료 번호와 남이 넣은 글자를 찾는다 */
function scan(json: Json, foreign: Foreign, defaultIdKind: IdKind): string[] {
  const hits: string[] = [];
  const text = JSON.stringify(json);
  for (const marker of foreign.markers)
    if (text.includes(marker)) hits.push(`표시 ${marker}`);
  const walk = (node: unknown, path: string) => {
    if (Array.isArray(node)) {
      node.forEach((child, i) => {
        walk(child, `${path}[${i}]`);
      });
      return;
    }
    if (node === null || typeof node !== "object") return;
    const obj = node as Record<string, unknown>;
    const looksIngredient =
      "unit" in obj || "category" in obj || "removable" in obj;
    const looksRecipe = "kcal" in obj || "mainProtein" in obj;
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === "number") {
        if (key === "recipeId" && foreign.recipes.has(value))
          hits.push(`${path}.${key}=${value} (남의 레시피)`);
        if (key === "ingredientId" && foreign.ingredients.has(value))
          hits.push(`${path}.${key}=${value} (남의 재료)`);
        if (key === "id") {
          const kind = looksIngredient
            ? "ingredient"
            : looksRecipe
              ? "recipe"
              : defaultIdKind;
          if (kind === "recipe" && foreign.recipes.has(value))
            hits.push(`${path}.id=${value} (남의 레시피)`);
          if (kind === "ingredient" && foreign.ingredients.has(value))
            hits.push(`${path}.id=${value} (남의 재료)`);
        }
      }
      walk(value, `${path}.${key}`);
    }
  };
  walk(json, "$");
  return hits;
}

function cell(plan: Plan, date: string, slot: string): PlanMeal | null {
  return (
    plan?.days
      .flatMap((d) => d.meals)
      .find((m) => m.date === date && m.slot === slot) ?? null
  );
}

function swappable(plan: Plan, avoid: string[]): PlanMeal | null {
  const cells = plan?.days.flatMap((d) => d.meals) ?? [];
  return (
    cells.find(
      (m) =>
        m.date >= "2026-12-09" &&
        m.slot !== "snack" &&
        m.kind === "recipe" &&
        m.swapCandidates.length > 0 &&
        !avoid.includes(`${m.date}/${m.slot}`),
    ) ?? null
  );
}

function diffKeys(a: string, b: string): string[] {
  const x = JSON.parse(a) as Record<string, Json>;
  const y = JSON.parse(b) as Record<string, Json>;
  return Object.keys(x).filter(
    (k) => JSON.stringify(x[k]) !== JSON.stringify(y[k]),
  );
}

export async function runMixingChecks(
  options: MixingOptions,
): Promise<Check[]> {
  const { base, aiScriptPath, cronSecret } = options;
  const checks: Check[] = [];
  const called = new Set<string>();

  function check(c: string, name: string, pass: boolean, detail?: unknown) {
    checks.push({ c, name, pass, detail: pass ? undefined : detail });
    console.log(
      `${pass ? "통과" : "실패"} [${c}] ${name}${pass ? "" : `  → ${JSON.stringify(detail).slice(0, 600)}`}`,
    );
  }

  async function call(
    who: User | null,
    method: string,
    path: string,
    body?: unknown,
    extra: Record<string, string> = {},
    today: string | null = TODAY,
  ): Promise<Res> {
    const key = endpointKeyOf(method, path);
    if (key !== null) called.add(key);
    const headers: Record<string, string> = {
      "expo-origin": "jipbap://",
      ...extra,
    };
    if (today !== null) headers["X-E2E-Today"] = today;
    if (who !== null && who.jar.size > 0 && extra.authorization === undefined)
      headers.cookie = who.cookie();
    if (body !== undefined) headers["content-type"] = "application/json";
    const response = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    who?.take(response);
    const text = await response.text();
    let json: Json = text;
    try {
      json = JSON.parse(text);
    } catch {
      // JSON이 아니면 글자 그대로 둔다
    }
    return { status: response.status, json };
  }

  const get = (who: User | null, path: string) => call(who, "GET", path);

  async function signIn(user: User) {
    const r = await call(
      user,
      "POST",
      "/api/auth/sign-in/email",
      { email: user.email, password: user.password },
      {},
      null,
    );
    if (r.status !== 200)
      throw new Error(
        `${user.label} 로그인 실패 ${r.status} ${JSON.stringify(r.json)}`,
      );
  }

  async function signUp(user: User, name: string) {
    const r = await call(
      user,
      "POST",
      "/api/auth/sign-up/email",
      {
        email: user.email,
        password: user.password,
        name,
        age14: true,
        termsVersion: TERMS_VERSION,
      },
      {},
      null,
    );
    if (r.status !== 200)
      throw new Error(
        `${user.label} 신청 실패 ${r.status} ${JSON.stringify(r.json)}`,
      );
  }

  // ── DB (E2E 로컬 DB만, 읽기만). PGlite 서버는 연결을 하나씩 받으므로 질의마다 열고 닫는다 ──
  async function sql<T = Record<string, unknown>>(
    text: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    const client = new pg.Client({
      connectionString: LOCAL_E2E_DATABASE_URL,
      ssl: false,
    });
    await client.connect();
    try {
      return (await client.query(text, params)).rows as T[];
    } finally {
      await client.end();
    }
  }
  /**
   * 서버가 생성에 넘기는 최근 사용 횟수를 E2E DB에서 같은 함수(loadRecentMenuCounts)로 구한다 (B3-83 1번, BUG-BA10-1).
   * 그 값은 응답에 나오지 않고, 서버의 시드가 무작위라 생성 결과로는 정해진 답을 볼 수 없어서 함수를 직접 부른다.
   * data/ 파일의 `import "server-only"`는 Next 밖에서 던지므로 이 검사 프로세스에서만 빈 모듈로 바꾼다
   * (scripts/model-compare/register.mjs와 같은 방법).
   */
  async function recentMenuCountsOf(
    userId: string,
    weekStart: string,
  ): Promise<Record<string, number>> {
    if (!serverOnlyStubbed) {
      registerHooks({
        resolve(specifier, context, nextResolve) {
          return specifier === "server-only"
            ? { url: "data:text/javascript,export{}", shortCircuit: true }
            : nextResolve(specifier, context);
        },
      });
      serverOnlyStubbed = true;
    }
    const { loadRecentMenuCounts } = await import("../../data/week-store.ts");
    const client = new pg.Client({
      connectionString: LOCAL_E2E_DATABASE_URL,
      ssl: false,
    });
    await client.connect();
    try {
      const rows = await loadRecentMenuCounts(
        drizzle(client, { schema }),
        userId as UserId,
        weekStart,
      );
      return Object.fromEntries(rows.map((row) => [row.name, row.count]));
    } finally {
      await client.end();
    }
  }
  /** 그 4주의 점심·저녁 레시피 칸을 메뉴 이름으로 센다. userIds의 식단만 센다 (검사가 따로 세는 기준값). */
  async function countMenusOf(
    userIds: readonly string[],
    weekStart: string,
  ): Promise<Record<string, number>> {
    const rows = await sql<{ name: string; n: string }>(
      `select r.name, count(*) n from plan_items p join weekly_plans w on w.id = p.plan_id join recipes r on r.id = p.recipe_id
       where w.user_id = any($1) and w.week_start = any($2::date[]) and p.slot in ('lunch', 'dinner') and p.kind = 'recipe'
       group by r.name`,
      [userIds, [7, 14, 21, 28].map((days) => addDays(weekStart, -days))],
    );
    return Object.fromEntries(rows.map((row) => [row.name, Number(row.n)]));
  }
  /** 그 사람의 동의 줄 (번호순). 시각은 글자로 비교한다. */
  async function consentRowsOf(userId: string) {
    return sql<{
      kind: string;
      version: string;
      agreed_at: string;
      withdrawn_at: string | null;
    }>(
      `select kind, version, agreed_at::text, withdrawn_at::text from consent_records where user_id = $1 order by id`,
      [userId],
    );
  }
  async function userIdOf(email: string): Promise<string> {
    const rows = await sql<{ id: string }>(
      `select id from "user" where email = $1`,
      [email],
    );
    const id = rows[0]?.id;
    if (id === undefined) throw new Error(`사용자 없음: ${email}`);
    return id;
  }
  async function idsOf(
    table: "recipes" | "ingredients",
    userId: string,
  ): Promise<Set<number>> {
    const rows = await sql<{ id: number }>(
      `select id from ${table} where user_id = $1`,
      [userId],
    );
    return new Set(rows.map((r) => Number(r.id)));
  }
  async function countRowsOf(userId: string): Promise<Record<string, number>> {
    const q = async (text: string) =>
      Number((await sql<{ n: string }>(text, [userId]))[0].n);
    return {
      user: await q(`select count(*) n from "user" where id = $1`),
      session: await q(`select count(*) n from session where user_id = $1`),
      account: await q(`select count(*) n from account where user_id = $1`),
      weekly_plans: await q(
        `select count(*) n from weekly_plans where user_id = $1`,
      ),
      plan_items: await q(
        `select count(*) n from plan_items p join weekly_plans w on w.id = p.plan_id where w.user_id = $1`,
      ),
      shopping_checks: await q(
        `select count(*) n from shopping_checks s join weekly_plans w on w.id = s.plan_id where w.user_id = $1`,
      ),
      meal_ratings: await q(
        `select count(*) n from meal_ratings m join weekly_plans w on w.id = m.plan_id where w.user_id = $1`,
      ),
      recipes: await q(`select count(*) n from recipes where user_id = $1`),
      recipe_ingredients: await q(
        `select count(*) n from recipe_ingredients ri join recipes r on r.id = ri.recipe_id where r.user_id = $1`,
      ),
      ingredients: await q(
        `select count(*) n from ingredients where user_id = $1`,
      ),
      ingredient_coupang_products: await q(
        `select count(*) n from ingredient_coupang_products c join ingredients i on i.id = c.ingredient_id where i.user_id = $1`,
      ),
      remembered_meals: await q(
        `select count(*) n from remembered_meals where user_id = $1`,
      ),
      recipe_idempotency_keys: await q(
        `select count(*) n from recipe_idempotency_keys where user_id = $1`,
      ),
      settings: await q(`select count(*) n from settings where user_id = $1`),
      consent_records: await q(
        `select count(*) n from consent_records where user_id = $1`,
      ),
      ai_usage: await q(`select count(*) n from ai_usage where user_id = $1`),
      conversations: await q(
        `select count(*) n from conversations where user_id = $1`,
      ),
      conversation_turns: await q(
        `select count(*) n from conversation_turns t join conversations c on c.id = t.conversation_id where c.user_id = $1`,
      ),
      // 말로 시키기 기록 (B3-81, B3-75 5번·B3-78 8번): Y의 기록 끄기·대화 지우기·계정 삭제가 X의 기록을 지우지 않는지 센다
      assistant_logs: await q(
        `select count(*) n from assistant_logs where user_id = $1`,
      ),
      personal_data_erasures: await q(
        `select count(*) n from personal_data_erasures where user_id = $1`,
      ),
      body_profiles: await q(
        `select count(*) n from body_profiles where user_id = $1`,
      ),
      weight_records: await q(
        `select count(*) n from weight_records where user_id = $1`,
      ),
      deleted_weight_dates: await q(
        `select count(*) n from deleted_weight_dates where user_id = $1`,
      ),
    };
  }

  /**
   * 되묻기로 대화를 하나 만든다 (B3-38): 가짜 AI 대본에 그 문장의 되묻기를 넣고, 앱처럼 features "conversation"과
   * Idempotency-Key를 실어 대화 입력을 부른다. 그 사람은 AI 켜짐·동의 상태여야 한다. 대화 번호를 돌려준다.
   */
  async function startConversationOf(
    who: User,
    text: string,
    question: string,
  ): Promise<number> {
    addScriptEntry(text, [
      [{ name: "ask_clarification", input: { question } }],
    ]);
    const res = await call(
      who,
      "POST",
      "/api/assistant/proposals",
      {
        text,
        viewedWeek: W,
        selectedDay: null,
        features: [CONVERSATION_FEATURE],
      },
      { "Idempotency-Key": `qa3-01-${who.label}-start-0001` },
    );
    const conversation = (
      res.json as { conversation?: { id: number; turn: number } }
    ).conversation;
    check(
      "준비",
      `${who.label} 되묻기로 대화 시작 (1턴)`,
      res.status === 200 &&
        conversation?.turn === 1 &&
        (res.json as { clarification?: { question: string } }).clarification
          ?.question === question,
      res,
    );
    if (conversation === undefined) throw new Error("대화를 만들지 못했다");
    return conversation.id;
  }

  /** 대화에 이어 말한다 (B3-38). */
  function sayTo(who: User, conversationId: number, text: string, key: string) {
    return call(
      who,
      "POST",
      `/api/conversations/${conversationId}/messages`,
      {
        text,
        viewedWeek: W,
        selectedDay: null,
        features: [CONVERSATION_FEATURE],
      },
      { "Idempotency-Key": key },
    );
  }

  /** 그 사람이 앱에서 읽는 모든 GET (탭·위젯이 쓰는 주소). 위젯은 식단 GET의 값을 쓴다 (api-v2 10.2) */
  async function readAll(who: User, ownRecipeIds: number[]) {
    const out: Record<string, { res: Res; idKind: IdKind }> = {};
    const add = async (path: string, idKind: IdKind) => {
      out[path] = { res: await get(who, path), idKind };
    };
    await add("/api/me", null);
    for (const w of ["2026-11-30", W, W_NEXT, W_XONLY]) {
      await add(`/api/weeks/${w}/plan`, "recipe");
      await add(`/api/weeks/${w}/shopping-list`, "recipe");
      await add(`/api/weeks/${w}/remembered-meals`, null);
    }
    await add("/api/remembered-meals", null);
    await add("/api/recipes", "recipe");
    await add("/api/recipes/trash", "recipe");
    await add("/api/ingredients", "ingredient");
    await add("/api/ingredients/manage", "ingredient");
    await add("/api/staples", "ingredient");
    await add("/api/settings", null);
    await add("/api/conversations", null);
    await add("/api/body-profile", null);
    await add("/api/weight-records", null);
    await add("/api/body-profile/recommendation", null);
    for (const id of ownRecipeIds) await add(`/api/recipes/${id}`, "recipe");
    return out;
  }

  function sweep(
    c: string,
    label: string,
    reads: Awaited<ReturnType<typeof readAll>>,
    foreign: Foreign,
  ) {
    let bad = 0;
    for (const [path, { res, idKind }] of Object.entries(reads)) {
      const hits = scan(res.json, foreign, idKind);
      if (res.status !== 200 || hits.length > 0) {
        bad += 1;
        check(c, `${label} ${path}에 남의 것이 없다`, false, {
          status: res.status,
          hits,
        });
      }
    }
    check(
      c,
      `${label}: 읽기 주소 ${Object.keys(reads).length}개 모두 200이고 남의 레시피·재료 번호·표시 글자가 없다`,
      bad === 0,
      bad,
    );
  }

  async function planOf(who: User, week: string): Promise<Plan> {
    const r = await get(who, `/api/weeks/${week}/plan`);
    return (r.json as { view: { plan: Plan } }).view.plan;
  }

  async function shoppingItems(
    who: User,
    week: string,
  ): Promise<ShoppingItem[] | null> {
    const r = await get(who, `/api/weeks/${week}/shopping-list`);
    const list = (
      r.json as {
        view?: { list: null | { categories: { items: ShoppingItem[] }[] } };
      }
    ).view?.list;
    if (list === undefined)
      throw new Error(`장보기 읽기 실패 ${r.status} ${JSON.stringify(r.json)}`);
    return list === null ? null : list.categories.flatMap((c) => c.items);
  }

  async function ingredientIdByName(who: User, name: string): Promise<number> {
    const r = await get(who, "/api/ingredients");
    const found = (
      r.json as { view: { id: number; name: string }[] }
    ).view.find((i) => i.name === name);
    if (found === undefined)
      throw new Error(`${who.label}의 재료 없음: ${name}`);
    return found.id;
  }

  const propose = (who: User, text: string, viewedWeek: string) =>
    call(who, "POST", "/api/assistant/proposals", {
      text,
      viewedWeek,
      selectedDay: null,
    });

  async function proposeAndApply(who: User, text: string, viewedWeek: string) {
    const proposal = await propose(who, text, viewedWeek);
    const lines = (
      (proposal.json as { proposal?: { lines: Line[] } }).proposal?.lines ?? []
    ).filter((l) => l.preview.basis !== null);
    if (lines.length === 0) return { proposal, apply: null };
    const apply = await call(who, "POST", "/api/assistant/proposals/apply", {
      lines: lines.map((l) => ({
        action: l.preview.action,
        basis: l.preview.basis,
      })),
    });
    return { proposal, apply };
  }

  /** 몸 정보 도구를 알리고(B3-44) 제안한 뒤 적용할 줄이 있으면 적용한다. */
  async function proposeAndApplyBody(text: string) {
    const proposal = await call(Y, "POST", "/api/assistant/proposals", {
      text,
      viewedWeek: W,
      selectedDay: null,
      features: [CONVERSATION_FEATURE, BODY_INFO_FEATURE],
    });
    const lines = (
      (proposal.json as { proposal?: { lines: Line[] } }).proposal?.lines ?? []
    ).filter((l) => l.preview.basis !== null);
    if (lines.length === 0) return { proposal, apply: null };
    const apply = await call(Y, "POST", "/api/assistant/proposals/apply", {
      lines: lines.map((l) => ({
        action: l.preview.action,
        basis: l.preview.basis,
      })),
    });
    return { proposal, apply };
  }

  function addScriptEntry(text: string, turns: unknown[][]) {
    const script = JSON.parse(readFileSync(aiScriptPath, "utf8")) as {
      proposals: { text: string }[];
    };
    script.proposals = script.proposals.filter((p) => p.text !== text);
    script.proposals.push({ text, turns } as { text: string });
    writeFileSync(aiScriptPath, JSON.stringify(script, null, 2));
  }

  /** 한 사람의 데이터 전체(앱이 보는 값)를 한 덩어리로. 전후 비교용 */
  async function snapshot(who: User, recipeIds: number[]): Promise<string> {
    const reads = await readAll(who, recipeIds);
    const plain: Record<string, Json> = {};
    for (const [path, { res }] of Object.entries(reads)) plain[path] = res.json;
    return JSON.stringify(plain);
  }

  // ── 실행 ─────────────────────────────────────────────────────────
  const X = new User("X", E2E_ACCOUNT.email, X_PASSWORD);
  const Y = new User("Y", "qa-y@example.com", Y_PASSWORD);
  const Z = new User("Z", "qa-z@example.com", Z_PASSWORD);

  async function setup() {
    // 준비: X 로그인·AI 동의, Y·Z 신청, Y 승인
    await signIn(X);
    const meX = await get(X, "/api/me");
    check(
      "준비",
      "X는 승인됨·관리자",
      JSON.stringify(meX.json).includes('"status":"approved"') &&
        JSON.stringify(meX.json).includes('"role":"admin"'),
      meX.json,
    );
    const consent = await call(X, "POST", "/api/me/ai-consent", {
      version: AI_CONSENT_VERSION,
    });
    check("준비", "X AI 동의 200", consent.status === 200, consent);
    // 몸 정보 동의 둘 (B3-40 8번, 후속 (가)): E2E 서버에서만 받는 시험 버전으로 X가 ①·②에 동의해 둔다.
    // /api/me가 알려 준 지금 버전을 그대로 보낸다(앱과 같다)
    const xBodyConsent0 = (
      meX.json as {
        me: {
          bodyConsent: {
            storage: { version: string | null };
            ai: { version: string | null };
          };
        };
      }
    ).me.bodyConsent;
    const xStorage = await call(X, "POST", "/api/me/body-storage-consent", {
      version: xBodyConsent0.storage.version,
    });
    const xBodyAi = await call(X, "POST", "/api/me/body-ai-consent", {
      version: xBodyConsent0.ai.version,
    });
    const xBodyConsent1 = (await get(X, "/api/me")).json as {
      me: { bodyConsent: unknown };
    };
    check(
      "준비",
      "X ①·② 동의 200 (E2E 시험 버전) → /api/me bodyConsent 둘 다 agreed",
      xBodyConsent0.storage.version !== null &&
        okOf(xStorage) &&
        okOf(xBodyAi) &&
        JSON.stringify(xBodyConsent1.me.bodyConsent) ===
          JSON.stringify({
            storage: {
              status: "agreed",
              version: xBodyConsent0.storage.version,
            },
            ai: { status: "agreed", version: xBodyConsent0.ai.version },
          }),
      [xBodyConsent0, xStorage, xBodyAi, xBodyConsent1],
    );
    // 말로 시키기 기록 동의 (B3-75 5번): /api/me가 알려 준 지금 버전으로 X가 켜 둔다(B3-80부터 "2026-12-11", 그 전은 E2E 시험 버전). 아래 Y의 켜기·끄기 뒤 X의 /api/me가 그대로인지 스냅숏이 본다
    const xLogVersion = (
      xBodyConsent1.me as { assistantLogConsent?: { version: string | null } }
    ).assistantLogConsent?.version;
    const xLogConsent = await call(X, "POST", "/api/me/assistant-log-consent", {
      version: xLogVersion,
    });
    const xLogState = (
      (await get(X, "/api/me")).json as {
        me: { assistantLogConsent?: { status: string } };
      }
    ).me.assistantLogConsent;
    check(
      "준비",
      "X 기록 동의 200 (/api/me의 지금 버전) → /api/me assistantLogConsent agreed",
      typeof xLogVersion === "string" &&
        okOf(xLogConsent) &&
        xLogState?.status === "agreed",
      [xLogVersion, xLogConsent, xLogState],
    );
    // 몸 정보·몸무게 기록 (B3-41 7번): X에 몸 정보(계산 예 가)와 몸무게 기록 둘(오늘·12-01)을 넣어 둔다.
    // 아래 7번에서 Y가 같은 날짜로 넣기·지우기를 해도 X의 줄 수·값이 그대로인지 본다
    const xBodyProfile = await call(X, "PUT", "/api/body-profile", {
      birthYear: 1991,
      sex: "male",
      heightCm: 175,
      weightKg: 75,
      activity: "sedentary",
      strengthTraining: true,
      goalKind: "lose",
      goalAmountKg: 5,
      goalWeeks: 13,
    });
    const xWeight = await call(
      X,
      "PUT",
      `/api/weight-records/${X_WEIGHT_DATE}`,
      {
        weightKg: 76.2,
        skeletalMuscleKg: 33.1,
      },
    );
    // 건강 앱 값 (B3-46): 11-30은 새 줄, 12-01은 직접 줄이 이겨 그대로, 25.0 kg은 범위 밖이라 건너뜀
    const xHealth = await call(X, "POST", "/api/weight-records/health", {
      rows: [
        { date: X_HEALTH_DATE, weightKg: 77.74, bodyFatPct: 22.2 },
        { date: X_WEIGHT_DATE, weightKg: 80 },
        { date: "2026-11-29", weightKg: 25 },
      ],
    });
    const xBodyRows = await countRowsOf(await userIdOf(X.email));
    check(
      "준비",
      "X 몸 정보·몸무게 기록·건강 앱 저장 200 → 몸 정보 1줄, 몸무게 기록 3줄 (건강 앱 saved 1·unchanged 1·skipped 1)",
      okOf(xBodyProfile) &&
        okOf(xWeight) &&
        JSON.stringify(xHealth.json) ===
          JSON.stringify({ ok: true, saved: 1, unchanged: 1, skipped: 1 }) &&
        xBodyRows.body_profiles === 1 &&
        xBodyRows.weight_records === 3,
      [xBodyProfile, xWeight, xHealth, xBodyRows],
    );
    // 지운 날 (B3-65): X가 건강 앱 줄 하나를 넣고 지운다 → 같은 날짜를 다시 보내도 저장되지 않는다(unchanged).
    // 아래 7번에서 Y가 같은 날짜를 보내면 Y 자기 줄은 저장되는지 본다
    const xDeletedHealth = await call(X, "POST", "/api/weight-records/health", {
      rows: [{ date: X_DELETED_DATE, weightKg: 77.9 }],
    });
    const xDeleteDay = await call(
      X,
      "DELETE",
      `/api/weight-records/${X_DELETED_DATE}`,
    );
    const xDeletedAgain = await call(X, "POST", "/api/weight-records/health", {
      rows: [{ date: X_DELETED_DATE, weightKg: 77.9 }],
    });
    const xRowsAfterDelete = await countRowsOf(await userIdOf(X.email));
    check(
      "준비",
      "X 건강 앱 줄을 지운 날을 다시 보냄 → saved 0·unchanged 1, 몸무게 기록 3줄 그대로·지운 날 1줄",
      okOf(xDeletedHealth) &&
        okOf(xDeleteDay) &&
        JSON.stringify(xDeletedAgain.json) ===
          JSON.stringify({ ok: true, saved: 0, unchanged: 1, skipped: 0 }) &&
        xRowsAfterDelete.weight_records === 3 &&
        xRowsAfterDelete.deleted_weight_dates === 1,
      [xDeletedHealth, xDeleteDay, xDeletedAgain, xRowsAfterDelete],
    );
    // 공식 추천 (B3-43): X의 추천은 계산 예 가 그대로 2,140 kcal·150 g. 아래 7번에서 Y의 추천·저장이 X의 하루 기준을 바꾸지 않는지 본다
    const xRecommendation = await get(X, "/api/body-profile/recommendation");
    const xRecommendationView = (
      xRecommendation.json as { view?: { kcal?: number; proteinG?: number } }
    ).view;
    check(
      "준비",
      "X 공식 추천 200 → 2,140 kcal·150 g (계산 예 가)",
      okOf(xRecommendation) &&
        xRecommendationView?.kcal === 2140 &&
        xRecommendationView?.proteinG === 150,
      xRecommendation,
    );
    await signUp(Y, "QA와이");
    await signUp(Z, "QA지");
    await signIn(Y);
    await signIn(Z);
    const yId = await userIdOf(Y.email);
    const zId = await userIdOf(Z.email);
    const xId = await userIdOf(X.email);
    // 대화 기록 (B3-37·B3-38): X·Y에 되묻기 대화 하나씩, 가짜 AI 대본으로 (Y는 아래 승인 다음에 AI를 잠시 켜고 만든다)
    const xConversation = await startConversationOf(
      X,
      "QA엑스대화 다음 주에 외식 하나 넣어 줘",
      "QA엑스대화 무슨 요일이요?",
    );
    addScriptEntry("QA엑스대화 목요일", [
      [
        {
          name: "ask_clarification",
          input: { question: "QA엑스대화 점심이요, 저녁이요?" },
        },
      ],
    ]);
    const xSecond = await sayTo(
      X,
      xConversation,
      "QA엑스대화 목요일",
      "qa3-01-X-turn-0002",
    );
    check(
      "준비",
      "X 대화에 이어 말하기 → 2턴 되묻기",
      xSecond.status === 200 &&
        (xSecond.json as { conversation?: { turn: number } }).conversation
          ?.turn === 2,
      xSecond,
    );
    const xSettingsBefore = await get(X, "/api/settings");
    const approve = await call(
      X,
      "POST",
      `/api/admin/applicants/${yId}/approve`,
      {},
    );
    check(
      "준비",
      "심바(X)가 Y 승인 200 ok",
      approve.status === 200 && okOf(approve),
      approve,
    );
    const yAiOn0 = await call(X, "PUT", `/api/admin/users/${yId}/features`, {
      aiEnabled: true,
    });
    const yConsent0 = await call(Y, "POST", "/api/me/ai-consent", {
      version: AI_CONSENT_VERSION,
    });
    check(
      "준비",
      "Y 대화를 만들려고 AI 잠시 켜기·동의",
      okOf(yAiOn0) && yConsent0.status === 200,
      [yAiOn0, yConsent0],
    );
    await startConversationOf(
      Y,
      "QA와이대화 75킬로인데 다음 주 가볍게",
      "QA와이대화 몇 끼를 가볍게 할까요?",
    );
    const yAiOff0 = await call(X, "PUT", `/api/admin/users/${yId}/features`, {
      aiEnabled: false,
    });
    check("준비", "Y AI 다시 끄기 (대화를 만든 뒤)", okOf(yAiOff0), yAiOff0);

    // d86e6e1: 승인된 새 사용자의 싫어하는 재료는 빈 칸, 심바 문장 없음
    const yView0 = (
      (await get(Y, "/api/settings")).json as { view: Record<string, unknown> }
    ).view;
    const xView0 = (xSettingsBefore.json as { view: Record<string, unknown> })
      .view;
    check(
      "d86e6e1",
      "승인 직후 Y의 싫어하는 재료는 빈 칸",
      yView0.dislikedIngredients === "",
      yView0.dislikedIngredients,
    );
    check(
      "d86e6e1",
      "X(심바 흉내)의 싫어하는 재료 문장은 그대로 있고 Y에게 들어가지 않았다",
      typeof xView0.dislikedIngredients === "string" &&
        xView0.dislikedIngredients.length > 0 &&
        !String(yView0.dislikedIngredients).includes(
          String(xView0.dislikedIngredients),
        ),
      { x: xView0.dislikedIngredients, y: yView0.dislikedIngredients },
    );
    check(
      "d86e6e1",
      "Y 설정의 나머지는 코드 기본값 (1800/165/일 점심, 150/50, 알림 14:00·21:00 켜짐)",
      yView0.dailyKcal === 1800 &&
        yView0.dailyProteinG === 165 &&
        yView0.cheatWeekday === "sun" &&
        yView0.cheatSlot === "lunch" &&
        yView0.dailyCarbG === 150 &&
        yView0.dailyFatG === 50 &&
        JSON.stringify(yView0.ratingReminders) ===
          JSON.stringify({
            lunch: { enabled: true, time: "14:00" },
            dinner: { enabled: true, time: "21:00" },
          }),
      yView0,
    );
    const yRecipeIds0 = await idsOf("recipes", yId);
    const yIngIds0 = await idsOf("ingredients", yId);
    check(
      "준비",
      "Y는 승인 때 레시피 19·재료 23을 받았다",
      yRecipeIds0.size === 19 && yIngIds0.size === 23,
      {
        r: yRecipeIds0.size,
        i: yIngIds0.size,
      },
    );

    // 4번: 일요일 예약 작업 (서버 오늘 2026-12-06 일요일)
    // Y의 사용량은 준비 때 만든 대화(가짜 AI, B3-60)만큼 있다. 예약 작업이 Y 몫을 더하지 않는지 본다
    const yUsageBeforeCron = await sql<{ n: string }>(
      `select count(*) n from ai_usage where user_id = $1`,
      [yId],
    );
    const cron = await call(
      null,
      "GET",
      "/api/cron/sunday-draft",
      undefined,
      { authorization: `Bearer ${cronSecret}` },
      null,
    );
    const cronResults = (cron.json as { results?: unknown[] }).results ?? [];
    check(
      "4",
      "예약 작업 200, 결과는 승인된 2명분(X·Y)",
      cron.status === 200 && cronResults.length === 2,
      cron,
    );
    const plansByUser = await sql<{ user_id: string; n: string }>(
      `select user_id, count(*) n from weekly_plans where week_start = $1 group by user_id`,
      [W],
    );
    const nOf = (id: string) =>
      Number(plansByUser.find((r) => r.user_id === id)?.n ?? 0);
    check(
      "4",
      "다음 주(12-07) 초안: X 1, Y 1, Z 0",
      nOf(xId) === 1 && nOf(yId) === 1 && nOf(zId) === 0,
      plansByUser,
    );
    const xRecipeIds = await idsOf("recipes", xId);
    const itemsOwner = await sql<{
      owner: string;
      recipe_owner: string | null;
    }>(
      `select w.user_id owner, r.user_id recipe_owner from plan_items p join weekly_plans w on w.id = p.plan_id left join recipes r on r.id = p.recipe_id where w.week_start = $1 and p.kind = 'recipe'`,
      [W],
    );
    const crossed = itemsOwner.filter((r) => r.owner !== r.recipe_owner);
    check(
      "4",
      "X·Y 초안의 레시피 칸은 모두 자기 레시피 (DB에서 칸마다 주인 비교)",
      crossed.length === 0 && itemsOwner.length > 0,
      {
        crossed: crossed.length,
        total: itemsOwner.length,
      },
    );
    const yUsageAfterCron = await sql<{ n: string }>(
      `select count(*) n from ai_usage where user_id = $1`,
      [yId],
    );
    check(
      "4",
      "예약 작업이 AI 서비스 호출 기록(ai_usage)에 Y 몫을 더하지 않았다 (Y 줄은 준비 때 대화 몫 그대로)",
      yUsageAfterCron[0]?.n === yUsageBeforeCron[0]?.n,
      { before: yUsageBeforeCron, after: yUsageAfterCron },
    );
    // 가짜 AI는 모델 이름 "e2e-fake"로 사용량을 남긴다(B3-60). 그 밖의 줄은 실제 Claude 호출이다. X는 AI 켜짐·동의·싫어하는
    // 재료가 있어 서버에 키가 들어가면 일요일 판정이 실제로 불린다. E2E 서버는 키를 받지 않으므로 실제 호출 줄은 없어야 한다.
    const realAiUsage = await sql<{ n: string }>(
      `select count(*) n from ai_usage where model <> 'e2e-fake'`,
    );
    check(
      "4",
      "실제 AI 호출 기록(ai_usage, 모델이 e2e-fake가 아닌 줄)이 한 줄도 없다 (E2E 서버는 실제 Claude를 부르지 않는다)",
      Number(realAiUsage[0]?.n) === 0,
      realAiUsage,
    );
    const zPlan = await get(Z, `/api/weeks/${W}/plan`);
    check(
      "4",
      "Z(신청자)는 식단 주소가 403 pending_approval",
      zPlan.status === 403 && reasonOf(zPlan) === "pending_approval",
      zPlan,
    );

    const yRecipeList = [...yRecipeIds0];
    const xRecipeList = [...xRecipeIds];
    const yPlanAfterCron = await snapshot(Y, yRecipeList);

    // ── X의 행동 (1번) ──
    const xRegen = await call(X, "POST", `/api/weeks/${W}/plan/regenerate`, {});
    check("1-X", "X 새로 짜기 ok", okOf(xRegen), xRegen);

    // 3번: AI 켜진 X가 대화 입력으로 "수요일 저녁 외식"을 적용
    const yPlanBeforeAi = await planOf(Y, W);
    const usageCountOf = async (userId: string) =>
      Number(
        (
          await sql<{ n: string }>(
            `select count(*) n from ai_usage where user_id = $1`,
            [userId],
          )
        )[0]?.n,
      );
    const xUsageBeforeAi = await usageCountOf(xId);
    const yUsageBeforeAi = await usageCountOf(yId);
    const ai = await proposeAndApply(X, "수요일 저녁 외식", W);
    check(
      "3",
      "X 대화 입력 200 ok",
      ai.proposal.status === 200 && okOf(ai.proposal),
      ai.proposal,
    );
    check(
      "3",
      "X 적용 200 ok",
      ai.apply !== null && ai.apply.status === 200 && okOf(ai.apply),
      ai.apply,
    );
    const xWed = cell(await planOf(X, W), "2026-12-09", "dinner");
    check("3", "X의 수요일(12-09) 저녁이 외식", xWed?.kind === "eat_out", xWed);
    const yPlanAfterAi = await planOf(Y, W);
    check(
      "3",
      "Y의 식단은 그대로 (수요일 저녁 포함 21칸 전부 같음)",
      JSON.stringify(yPlanBeforeAi) === JSON.stringify(yPlanAfterAi),
      cell(yPlanAfterAi, "2026-12-09", "dinner"),
    );
    const yAi = await propose(Y, "수요일 저녁 외식", W);
    check(
      "3",
      "Y의 대화 입력은 403 ai_disabled (꺼짐 안내)",
      yAi.status === 403 && reasonOf(yAi) === "ai_disabled",
      yAi,
    );
    const yApplyOff = await call(Y, "POST", "/api/assistant/proposals/apply", {
      lines: [
        {
          action: {
            type: "mark_meal_out",
            date: "2026-12-09",
            slot: "dinner",
            kind: "eat_out",
          },
          basis: { before: "x", after: "y" },
        },
      ],
    });
    check(
      "3",
      "Y의 적용도 403 ai_disabled",
      yApplyOff.status === 403 && reasonOf(yApplyOff) === "ai_disabled",
      yApplyOff,
    );
    const adminUsers = await get(X, "/api/admin/users");
    const usage = (
      adminUsers.json as {
        view: { isSelf: boolean; aiThisMonth: { calls: number } }[];
      }
    ).view;
    check(
      "3",
      "승인 화면 사용자 목록에 X·Y가 있고 Y의 이번 달 AI 호출은 준비 때 대화 몫 그대로 (꺼진 뒤 0번)",
      usage.length === 2 &&
        usage.find((u) => !u.isSelf)?.aiThisMonth.calls === yUsageBeforeAi,
      usage,
    );
    // B3-60 (OBS-2): 가짜 AI도 사용량을 남겨 "사용량이 X에만 늘었다"를 E2E로 본다
    const xUsageAfterAi = await usageCountOf(xId);
    const yUsageAfterAi = await usageCountOf(yId);
    check(
      "3",
      "AI 사용량이 X에만 늘었다 (가짜 AI 기록, DB와 승인 화면 둘 다)",
      xUsageAfterAi > xUsageBeforeAi &&
        yUsageAfterAi === yUsageBeforeAi &&
        (usage.find((u) => u.isSelf)?.aiThisMonth.calls ?? 0) >=
          xUsageAfterAi - xUsageBeforeAi,
      {
        x: [xUsageBeforeAi, xUsageAfterAi],
        y: [yUsageBeforeAi, yUsageAfterAi],
        usage,
      },
    );

    // 교체·외식·평가·확정
    let xPlan = await planOf(X, W);
    const swapCell = swappable(xPlan, ["2026-12-11/dinner"]);
    const swapTo = swapCell?.swapCandidates[0]?.recipe.id;
    const xSwap = await call(
      X,
      "PUT",
      `/api/meals/${swapCell?.date}/${swapCell?.slot}/recipe`,
      { recipeId: swapTo },
    );
    check("1-X", "X 교체 ok", okOf(xSwap), { xSwap, swapCell });
    const xOut = await call(X, "PUT", "/api/meals/2026-12-11/dinner/out", {
      kind: "eat_out",
    });
    check("1-X", "X 외식 표시 ok", okOf(xOut), xOut);
    xPlan = await planOf(X, W);
    const rateSlot =
      cell(xPlan, "2026-12-08", "lunch")?.kind === "recipe"
        ? "lunch"
        : "dinner";
    const xRate = await call(
      X,
      "PUT",
      `/api/meals/2026-12-08/${rateSlot}/rating`,
      { rating: "again" },
    );
    check("1-X", "X 평가 ok", okOf(xRate), xRate);
    const xConfirm = await call(X, "POST", `/api/weeks/${W}/plan/confirm`, {});
    check("1-X", "X 확정 ok", okOf(xConfirm), xConfirm);

    // 장보기 체크 (2번: 같은 이름 재료)
    const xItems = (await shoppingItems(X, W)) ?? [];
    const n1 = xItems.find((i) => !i.haveAtHome)?.name as string;
    const xN1 = await ingredientIdByName(X, n1);
    const xCheck = await call(
      X,
      "PUT",
      `/api/weeks/${W}/shopping-checks/${xN1}`,
      { haveAtHome: true },
    );
    check("1-X", `X 장보기 "${n1}" 집에 있음 ok`, okOf(xCheck), xCheck);

    // 레시피 손으로 추가 (새 재료 포함, 중복 방지 키)
    const xChicken = await ingredientIdByName(X, "닭가슴살");
    const xAdd = await call(
      X,
      "POST",
      "/api/recipes",
      {
        slot: "dinner",
        name: "QA엑스레시피",
        mainProtein: "chicken",
        kcal: 700,
        proteinG: 60,
        ingredients: [
          { kind: "existing", ingredientId: xChicken, amount: 200 },
          {
            kind: "new",
            name: "QA엑스재료",
            category: "veg_seasoning",
            unit: "g",
            coupangQuery: "",
            amount: 50,
          },
          {
            kind: "new",
            name: "QA엑스전용재료",
            category: "veg_seasoning",
            unit: "g",
            coupangQuery: "",
            amount: 20,
          },
        ],
      },
      { "Idempotency-Key": SHARED_IDEMPOTENCY_KEY },
    );
    const xNewRecipe = (xAdd.json as { recipeId: number }).recipeId;
    check(
      "1-X",
      "X 레시피 추가 ok (새 재료 QA엑스재료 포함)",
      okOf(xAdd),
      xAdd,
    );
    const xNewIng = await ingredientIdByName(X, "QA엑스재료");

    // 비활성화
    const xRecipes = (await get(X, "/api/recipes")).json as {
      view: {
        groups: {
          slot: string;
          recipes: { id: number; name: string; isActive: boolean }[];
        }[];
      };
    };
    const xDeact = xRecipes.view.groups
      .find((g) => g.slot === "dinner")
      ?.recipes.find((r) => r.isActive && r.name !== "QA엑스레시피") as {
      id: number;
      name: string;
    };
    const xDeactRes = await call(X, "PUT", `/api/recipes/${xDeact.id}/active`, {
      isActive: false,
    });
    check(
      "1-X",
      `X 레시피 비활성화 ok (${xDeact.name})`,
      okOf(xDeactRes),
      xDeactRes,
    );

    // 숨기기 (휴지통, B3-21): 점심 하나
    const xHidden = xRecipes.view.groups
      .find((g) => g.slot === "lunch")
      ?.recipes.find((r) => r.isActive) as { id: number; name: string };
    const xHiddenRes = await call(
      X,
      "PUT",
      `/api/recipes/${xHidden.id}/hidden`,
      {
        hidden: true,
      },
    );
    check(
      "1-X",
      `X 레시피 숨기기 ok (${xHidden.name})`,
      okOf(xHiddenRes),
      xHiddenRes,
    );

    // 상시 재고 (양파)
    const xOnion = await ingredientIdByName(X, "양파");
    const xStaple = await call(X, "PUT", `/api/staples/${xOnion}`, {
      isStaple: true,
    });
    check("1-X", "X 상시 재고 양파 넣기 ok", okOf(xStaple), xStaple);
    // 새 재료 만들기 (분량 없음, 상시 재고, B3-29)
    const xNewStaple = await call(X, "POST", "/api/staples", {
      name: "QA엑스분량없음",
      category: "veg_seasoning",
    });
    check("1-X", "X 새 재료 만들기 ok", okOf(xNewStaple), xNewStaple);

    // 확장 연결 (라-4 B3-53, api-v3 10.2): 연결 코드·토큰 주소는 없어졌다(404). 옛 PC 확장의 Bearer는 401
    const removedExtension = [
      await call(X, "POST", "/api/extension/pairing-code", {}),
      await call(X, "POST", "/api/extension/pairing-code", {
        client: "safari",
      }),
      await call(
        null,
        "POST",
        "/api/extension/token",
        { code: "12345678" },
        {},
        null,
      ),
      await call(null, "DELETE", "/api/extension/token", undefined, {
        authorization: `Bearer ${"q".repeat(43)}`,
      }),
    ];
    check(
      "1-X",
      "확장 연결 코드·토큰·확장 로그아웃 주소는 모두 404 unknown_endpoint (B3-53)",
      removedExtension.every(
        (r) => r.status === 404 && reasonOf(r) === "unknown_endpoint",
      ),
      removedExtension,
    );
    const xBearerOnly = await call(
      null,
      "PUT",
      `/api/ingredients/${xChicken}/coupang-product`,
      { url: "https://www.coupang.com/vp/products/9100001", unitAmount: 1000 },
      { authorization: `Bearer ${"q".repeat(43)}` },
    );
    check(
      "1-X",
      "옛 확장 토큰(Bearer)만으로 쿠팡 상품 저장 → 401",
      xBearerOnly.status === 401,
      xBearerOnly,
    );
    // 쿠팡 상품 저장 (앱 세션, 이름 없이 — 옛 PC 확장이 저장하던 모양)
    const xCoupang = await call(
      X,
      "PUT",
      `/api/ingredients/${xChicken}/coupang-product`,
      { url: "https://www.coupang.com/vp/products/9100001", unitAmount: 1000 },
    );
    check("1-X", "X 쿠팡 상품 저장 ok (닭가슴살)", okOf(xCoupang), xCoupang);
    // 묶음 라 B3-55 (api-v3 12.3·12.4): 이름 없이 저장한 상품에 앱 세션이 처음 담을 때 이름을 기억하고,
    // 앱 세션으로 이름과 함께 다시 저장한다 (빌드한 서버 + 앱 모양 쿠키)
    const xRememberName = await call(
      X,
      "POST",
      `/api/ingredients/${xChicken}/coupang-product/name`,
      {
        url: "https://www.coupang.com/vp/products/9100001",
        productName: "QA엑스쿠팡상품",
      },
    );
    check(
      "1-X",
      "X 앱 세션 이름 기억 (이름 없던 상품) → remembered: true",
      okOf(xRememberName) &&
        (xRememberName.json as { remembered?: boolean }).remembered === true,
      xRememberName,
    );
    const xAppSave = await call(
      X,
      "PUT",
      `/api/ingredients/${xChicken}/coupang-product`,
      {
        url: "https://www.coupang.com/vp/products/9100001",
        unitAmount: 1000,
        productName: "QA엑스쿠팡상품",
      },
    );
    check(
      "1-X",
      "X 앱 세션 쿠팡 상품 저장 (이름 함께) ok, 응답에 이름",
      okOf(xAppSave) &&
        (xAppSave.json as { product?: { productName?: string } }).product
          ?.productName === "QA엑스쿠팡상품",
      xAppSave,
    );

    // 설정 (기준, 싫어하는 재료, 탄수지방, 평가 시각)
    const xs = [
      await call(X, "PUT", "/api/settings", {
        dailyKcal: 2100,
        dailyProteinG: 170,
        cheatWeekday: "sat",
        cheatSlot: "dinner",
      }),
      await call(X, "PUT", "/api/settings/disliked-ingredients", {
        text: "QA엑스싫어함 오이",
      }),
      await call(X, "PUT", "/api/settings/nutrition-extra", {
        dailyCarbG: 155,
        dailyFatG: 52,
      }),
      await call(X, "PUT", "/api/settings/rating-reminders", {
        lunch: { enabled: true, time: "13:30" },
        dinner: { enabled: false, time: "20:30" },
      }),
    ];
    check("1-X", "X 설정 4가지 저장 ok", xs.every(okOf), xs);

    // 기억해 둔 일정 (대화 입력, 식단 없는 다음 주)
    const xRemember = await proposeAndApply(
      X,
      "다음 주 수요일 저녁 외식",
      W_NEXT,
    );
    check(
      "1-X",
      "X 기억해 둔 일정 (12-16 저녁 외식) 적용 ok",
      xRemember.apply !== null && okOf(xRemember.apply),
      xRemember,
    );
    const xRem = await get(X, `/api/weeks/${W_NEXT}/remembered-meals`);
    check(
      "1-X",
      "X의 12-14 주 기억 1개",
      (xRem.json as { view: unknown[] }).view.length === 1,
      xRem,
    );

    // X만 식단이 있는 주 (7번용)
    const xr2 = await call(
      X,
      "POST",
      `/api/weeks/${W_XONLY}/plan/regenerate`,
      {},
    );
    const xc2 = await call(X, "POST", `/api/weeks/${W_XONLY}/plan/confirm`, {});
    check("준비", "X만 12-21 주 식단·확정", okOf(xr2) && okOf(xc2), [xr2, xc2]);

    const foreignForY: Foreign = {
      recipes: await idsOf("recipes", xId),
      ingredients: await idsOf("ingredients", xId),
      markers: X_MARKERS,
    };

    // ── 1번: Y로 모든 읽기 주소를 보고 X의 것이 없다 ──
    sweep("1", "Y", await readAll(Y, yRecipeList), foreignForY);
    const yPlanNow = await planOf(Y, W);
    check(
      "1",
      "Y의 12-07 주는 초안 그대로 (X의 확정이 옮지 않음)",
      yPlanNow?.status === "draft",
      yPlanNow?.status,
    );
    check(
      "1",
      "Y의 12-09 저녁·12-11 저녁은 외식이 아니다 (X의 외식이 옮지 않음)",
      cell(yPlanNow, "2026-12-09", "dinner")?.kind !== "eat_out" &&
        cell(yPlanNow, "2026-12-11", "dinner")?.kind !== "eat_out",
      [
        cell(yPlanNow, "2026-12-09", "dinner")?.kind,
        cell(yPlanNow, "2026-12-11", "dinner")?.kind,
      ],
    );
    check(
      "1",
      "Y의 12-07 주 칸에 평가가 하나도 없다",
      (yPlanNow?.days.flatMap((d) => d.meals) ?? []).every(
        (m) => m.rating === null,
      ),
      null,
    );
    const ySet = (await get(Y, "/api/settings")).json as {
      view: Record<string, unknown>;
    };
    check(
      "1",
      "Y 설정은 기본값 그대로 (X의 2100·토 저녁·155/52·13:30 아님)",
      JSON.stringify(ySet.view) === JSON.stringify(yView0),
      ySet.view,
    );
    check(
      "1",
      "Y의 장보기(12-07)는 확정 전이라 목록 없음",
      (await shoppingItems(Y, W)) === null,
      null,
    );
    const yStaples = (await get(Y, "/api/staples")).json as {
      view: { staples: { name: string }[] };
    };
    check(
      "1",
      "Y의 상시 재고에 양파가 없다 (X만 넣음)",
      !yStaples.view.staples.some((s) => s.name === "양파"),
      yStaples.view.staples.map((s) => s.name),
    );
    // 레시피 폼 재료 목록의 상시 재고 여부(isStaple)도 사람마다다
    const onionIsStaple = async (who: User) =>
      (
        (await get(who, "/api/ingredients")).json as {
          view: { name: string; isStaple?: boolean }[];
        }
      ).view.find((i) => i.name === "양파")?.isStaple;
    const yOnionIsStaple = await onionIsStaple(Y);
    check(
      "1",
      "Y의 레시피 폼 재료 목록에서 양파는 상시 재고가 아니다 (X만 넣음)",
      yOnionIsStaple === false,
      yOnionIsStaple,
    );
    const xOnionIsStaple = await onionIsStaple(X);
    check(
      "1-X",
      "X의 레시피 폼 재료 목록에서 양파는 상시 재고다",
      xOnionIsStaple === true,
      xOnionIsStaple,
    );
    const yRecipesNow = (await get(Y, "/api/recipes")).json as {
      view: {
        groups: {
          recipes: { id: number; name: string; isActive: boolean }[];
        }[];
      };
    };
    const yDeactTwin = yRecipesNow.view.groups
      .flatMap((g) => g.recipes)
      .find((r) => r.name === xDeact.name);
    check(
      "1",
      `Y의 같은 이름 레시피(${xDeact.name})는 활성 그대로`,
      yDeactTwin?.isActive === true,
      yDeactTwin,
    );
    const yDiff = diffKeys(yPlanAfterCron, await snapshot(Y, yRecipeList));
    check(
      "1",
      "앞의 모든 읽기 전후로 Y의 데이터가 예약 작업 직후와 같다",
      yDiff.length === 0,
      yDiff,
    );

    // ── 6번: Z(신청자)는 앱·확장 어디서도 데이터에 닿지 않는다 ──
    const zTargets: [string, string, unknown?][] = [
      ["GET", `/api/weeks/${W}/plan`],
      ["POST", `/api/weeks/${W}/plan/regenerate`, {}],
      ["POST", `/api/weeks/${W}/plan/confirm`, {}],
      ["PUT", "/api/meals/2026-12-10/lunch/recipe", { recipeId: swapTo }],
      ["PUT", "/api/meals/2026-12-10/lunch/out", { kind: "skip" }],
      ["DELETE", "/api/meals/2026-12-11/dinner/out"],
      ["GET", "/api/meals/2026-12-10/lunch/leftover"],
      [
        "PUT",
        "/api/meals/2026-12-10/lunch/leftover",
        { targetDate: "2026-12-11", targetSlot: "dinner" },
      ],
      ["PUT", "/api/meals/2026-12-08/lunch/rating", { rating: "meh" }],
      ["DELETE", "/api/meals/2026-12-08/lunch/rating"],
      ["GET", `/api/weeks/${W}/shopping-list`],
      ["PUT", `/api/weeks/${W}/shopping-checks/${xN1}`, { haveAtHome: false }],
      ["GET", `/api/weeks/${W_NEXT}/remembered-meals`],
      ["GET", "/api/remembered-meals"],
      ["DELETE", "/api/remembered-meals/2026-12-16/dinner"],
      ["GET", "/api/recipes"],
      [
        "POST",
        "/api/recipes",
        {
          slot: "dinner",
          name: "Z",
          mainProtein: "chicken",
          kcal: 700,
          proteinG: 60,
          ingredients: [],
        },
      ],
      ["GET", `/api/recipes/${xNewRecipe}`],
      [
        "PUT",
        `/api/recipes/${xNewRecipe}`,
        {
          name: "Z",
          mainProtein: "chicken",
          kcal: 1,
          proteinG: 1,
          ingredients: [],
        },
      ],
      ["PUT", `/api/recipes/${xNewRecipe}/active`, { isActive: false }],
      ["PUT", `/api/recipes/${xNewRecipe}/hidden`, { hidden: true }],
      ["GET", "/api/recipes/trash"],
      ["DELETE", `/api/recipes/${xHidden.id}`],
      ["GET", `/api/recipes/${xNewRecipe}/hide-preview`],
      ["POST", "/api/recipes/nutrition-estimate", { ingredients: [] }],
      ["POST", "/api/recipes/disliked-check", { ingredients: [] }],
      ["GET", "/api/ingredients"],
      ["GET", "/api/ingredients/manage"],
      ["GET", `/api/ingredients/${xChicken}`],
      ["DELETE", `/api/ingredients/${xChicken}`],
      ["GET", `/api/ingredients/${xChicken}/delete-preview`],
      ["GET", `/api/ingredients/${xChicken}/unit-preview?unit=ml`],
      ["PUT", `/api/ingredients/${xChicken}/unit`, { unit: "ml" }],
      ["GET", "/api/staples"],
      ["POST", "/api/staples", { name: "Z", category: "veg_seasoning" }],
      ["PUT", `/api/staples/${xOnion}`, { isStaple: false }],
      [
        "PUT",
        `/api/ingredients/${xChicken}/coupang-product`,
        { url: "https://www.coupang.com/vp/products/1", unitAmount: 1 },
      ],
      ["DELETE", `/api/ingredients/${xChicken}/coupang-product`],
      [
        "POST",
        `/api/ingredients/${xChicken}/coupang-product/name`,
        { url: "https://www.coupang.com/vp/products/1", productName: "Z" },
      ],
      ["GET", "/api/settings"],
      [
        "PUT",
        "/api/settings",
        {
          dailyKcal: 1800,
          dailyProteinG: 165,
          cheatWeekday: "sun",
          cheatSlot: "lunch",
        },
      ],
      ["PUT", "/api/settings/disliked-ingredients", { text: "" }],
      [
        "PUT",
        "/api/settings/nutrition-extra",
        { dailyCarbG: 150, dailyFatG: 50 },
      ],
      [
        "PUT",
        "/api/settings/rating-reminders",
        {
          lunch: { enabled: true, time: "14:00" },
          dinner: { enabled: true, time: "21:00" },
        },
      ],
      [
        "POST",
        "/api/assistant/proposals",
        { text: "수요일 저녁 외식", viewedWeek: W, selectedDay: null },
      ],
      ["POST", "/api/assistant/proposals/apply", { lines: [] }],
      ["POST", "/api/me/ai-consent", { version: AI_CONSENT_VERSION }],
      ["DELETE", "/api/me/ai-consent"],
      ["POST", "/api/me/body-storage-consent", { version: "2026-12-07" }],
      ["DELETE", "/api/me/body-storage-consent"],
      ["POST", "/api/me/body-ai-consent", { version: "2026-12-07" }],
      ["DELETE", "/api/me/body-ai-consent"],
      ["POST", "/api/me/assistant-log-consent", { version: "e2e-test" }],
      ["DELETE", "/api/me/assistant-log-consent"],
      ["GET", "/api/body-profile"],
      ["PUT", "/api/body-profile", { birthYear: 1991 }],
      ["GET", "/api/weight-records"],
      ["PUT", `/api/weight-records/${X_WEIGHT_DATE}`, { weightKg: 70 }],
      ["DELETE", `/api/weight-records/${X_WEIGHT_DATE}`],
      ["POST", "/api/weight-records/health", { rows: [] }],
      ["GET", "/api/body-profile/recommendation"],
      [
        "POST",
        "/api/body-profile/recommendation/apply",
        { kcal: 2140, proteinG: 150 },
      ],
      ["GET", "/api/conversations"],
      ["DELETE", "/api/conversations"],
      ["GET", `/api/conversations/${xConversation}`],
      ["DELETE", `/api/conversations/${xConversation}`],
      [
        "POST",
        `/api/conversations/${xConversation}/messages`,
        { text: "QA지대화", viewedWeek: W, selectedDay: null },
      ],
      ["POST", `/api/conversations/${xConversation}/end`, {}],
      ["POST", "/api/extension/auto-cart-consent", { version: "e2e-test" }],
      ["GET", "/api/admin/applicants"],
      ["GET", "/api/admin/users"],
      ["POST", `/api/admin/applicants/${zId}/approve`, {}],
      ["POST", `/api/admin/applicants/${zId}/reject`, {}],
      ["PUT", `/api/admin/users/${yId}/features`, { aiEnabled: true }],
      ["POST", `/api/admin/users/${xId}/temporary-password`, {}],
    ];
    const xSnapBeforeZ = await snapshot(X, xRecipeList);
    let zBad = 0;
    for (const [method, path, body] of zTargets) {
      const r = await call(Z, method, path, body);
      if (!(r.status === 403 && reasonOf(r) === "pending_approval")) {
        zBad += 1;
        check("6", `Z ${method} ${path} → 403 pending_approval`, false, r);
      }
    }
    check(
      "6",
      `Z 세션: 사용자 데이터·AI·자동 담기 동의·관리자 주소 ${zTargets.length}개 모두 403 pending_approval`,
      zBad === 0,
      zBad,
    );
    const zMe = await get(Z, "/api/me");
    check(
      "6",
      "Z의 /api/me는 자기 상태(pending)만, 남의 이름·이메일 없음",
      JSON.stringify(zMe.json).includes('"status":"pending"') &&
        !JSON.stringify(zMe.json).includes(E2E_ACCOUNT.email) &&
        !JSON.stringify(zMe.json).includes("qa-y@"),
      zMe.json,
    );
    const zExt = await call(
      null,
      "GET",
      `/api/weeks/${W}/shopping-list`,
      undefined,
      {
        authorization: "Bearer zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz",
      },
    );
    check(
      "6",
      "옛 확장 토큰 모양(Bearer)만으로 장보기 401",
      zExt.status === 401,
      zExt,
    );
    const zDiff = diffKeys(xSnapBeforeZ, await snapshot(X, xRecipeList));
    check("6", "Z의 시도 뒤 X의 데이터가 그대로", zDiff.length === 0, zDiff);
    const zRows = await countRowsOf(zId);
    check(
      "6",
      "Z에게 식단·레시피·재료·설정·동의가 하나도 생기지 않았다",
      zRows.weekly_plans +
        zRows.recipes +
        zRows.ingredients +
        zRows.settings +
        zRows.consent_records +
        zRows.conversations +
        zRows.body_profiles +
        zRows.weight_records ===
        0,
      zRows,
    );

    // ── 7번: Y의 세션으로 X의 칸·레시피·재료 번호를 넣어 직접 부름 ──
    const xSnap7 = await snapshot(X, xRecipeList);
    const xRowsBefore7 = await countRowsOf(xId);
    check(
      "준비",
      `X의 말로 시키기 기록이 1줄 이상 (${xRowsBefore7.assistant_logs}줄, 준비의 기록 동의 뒤 말로 시키기)`,
      xRowsBefore7.assistant_logs >= 1,
      xRowsBefore7,
    );
    const xConsentsBefore7 = await consentRowsOf(xId);
    const yMe7 = (await get(Y, "/api/me")).json as {
      me: { bodyConsent: { storage: { version: string | null } } };
    };
    const testVersion = yMe7.me.bodyConsent.storage.version;
    const yAttack: { name: string; res: Res; expect: (r: Res) => boolean }[] =
      [];
    const attack = async (
      name: string,
      method: string,
      path: string,
      body: unknown,
      expect: (r: Res) => boolean,
      extra: Record<string, string> = {},
    ) => {
      yAttack.push({
        name,
        res: await call(Y, method, path, body, extra),
        expect,
      });
    };
    const is200 = (reason: string) => (r: Res) =>
      r.status === 200 && reasonOf(r) === reason;
    const isInvalidIngredient = (r: Res) =>
      r.status === 200 &&
      reasonOf(r) === "invalid_input" &&
      JSON.stringify(r.json).includes("unknown_ingredient");
    const notAdmin = (r: Res) =>
      r.status === 403 && reasonOf(r) === "not_admin";
    // X만 식단이 있는 주
    await attack(
      "GET 식단 (X만 있는 주)",
      "GET",
      `/api/weeks/${W_XONLY}/plan`,
      undefined,
      (r) =>
        r.status === 200 &&
        (r.json as { view: { plan: null } }).view.plan === null,
    );
    await attack(
      "POST 확정 (X만 있는 주)",
      "POST",
      `/api/weeks/${W_XONLY}/plan/confirm`,
      {},
      is200("no_plan"),
    );
    await attack(
      "PUT 교체 (X만 있는 주의 칸, X 레시피)",
      "PUT",
      "/api/meals/2026-12-22/lunch/recipe",
      { recipeId: xNewRecipe },
      is200("no_plan"),
    );
    await attack(
      "PUT 외식 (X만 있는 주의 칸)",
      "PUT",
      "/api/meals/2026-12-22/dinner/out",
      { kind: "skip" },
      is200("no_plan"),
    );
    await attack(
      "GET 남은 끼니 넣을 칸 (X만 있는 주의 칸, B3-26)",
      "GET",
      "/api/meals/2026-12-22/lunch/leftover",
      undefined,
      is200("no_plan"),
    );
    await attack(
      "PUT 남은 끼니 넣기 (X만 있는 주의 칸, B3-26)",
      "PUT",
      "/api/meals/2026-12-22/lunch/leftover",
      { targetDate: "2026-12-23", targetSlot: "dinner" },
      is200("no_plan"),
    );
    await attack(
      "DELETE 외식 해제 (X만 있는 주의 칸)",
      "DELETE",
      "/api/meals/2026-12-22/dinner/out",
      undefined,
      is200("no_plan"),
    );
    await attack(
      "GET 장보기 (X만 확정한 주)",
      "GET",
      `/api/weeks/${W_XONLY}/shopping-list`,
      undefined,
      (r) =>
        r.status === 200 &&
        (r.json as { view: { list: null } }).view.list === null,
    );
    await attack(
      "PUT 장보기 체크 (X만 확정한 주, X 재료)",
      "PUT",
      `/api/weeks/${W_XONLY}/shopping-checks/${xN1}`,
      { haveAtHome: false },
      is200("no_confirmed_plan"),
    );
    // 둘 다 있는 주 (Y는 초안)
    await attack(
      "PUT 교체 (Y 칸에 X의 레시피)",
      "PUT",
      "/api/meals/2026-12-10/lunch/recipe",
      { recipeId: swapTo },
      is200("not_a_candidate"),
    );
    await attack(
      "PUT 교체 (Y 칸에 X가 만든 레시피)",
      "PUT",
      "/api/meals/2026-12-10/dinner/recipe",
      { recipeId: xNewRecipe },
      is200("not_a_candidate"),
    );
    await attack(
      "PUT 평가 X가 평가한 칸 (Y 자기 칸이 됨, 아래에서 지움)",
      "PUT",
      `/api/meals/2026-12-08/${rateSlot}/rating`,
      { rating: "meh" },
      (r) => r.status === 200,
    );
    await attack(
      "DELETE 평가 같은 칸",
      "DELETE",
      `/api/meals/2026-12-08/${rateSlot}/rating`,
      undefined,
      (r) => r.status === 200,
    );
    // 기억
    await attack(
      "DELETE 기억 (X의 12-16 저녁)",
      "DELETE",
      "/api/remembered-meals/2026-12-16/dinner",
      undefined,
      (r) => r.status === 200 && okOf(r),
    );
    // 레시피
    await attack(
      "GET 레시피 수정 보기 (X 레시피)",
      "GET",
      `/api/recipes/${xNewRecipe}`,
      undefined,
      is200("not_found"),
    );
    await attack(
      "PUT 레시피 수정 (X 레시피)",
      "PUT",
      `/api/recipes/${xNewRecipe}`,
      {
        name: "QA와이가바꾼이름",
        mainProtein: "chicken",
        kcal: 999,
        proteinG: 60,
        ingredients: [],
      },
      is200("not_found"),
    );
    await attack(
      "PUT 레시피 끼니 바꾸기 (X 레시피, meals, B3-23)",
      "PUT",
      `/api/recipes/${xNewRecipe}`,
      {
        meals: ["lunch", "dinner"],
        name: "QA엑스레시피",
        mainProtein: "chicken",
        kcal: 700,
        proteinG: 60,
        ingredients: [
          { kind: "existing", ingredientId: xChicken, amount: 200 },
        ],
      },
      is200("not_found"),
    );
    await attack(
      "PUT 레시피 두 끼 켜기 (X 레시피, twoMeals, B3-25)",
      "PUT",
      `/api/recipes/${xNewRecipe}`,
      {
        twoMeals: true,
        name: "QA엑스레시피",
        mainProtein: "chicken",
        kcal: 1400,
        proteinG: 120,
        ingredients: [
          { kind: "existing", ingredientId: xChicken, amount: 400 },
        ],
      },
      is200("not_found"),
    );
    await attack(
      "POST 싫어하는 재료 검사 (X 레시피 번호, B3-28)",
      "POST",
      "/api/recipes/disliked-check",
      {
        recipeId: xNewRecipe,
        ingredients: [{ kind: "existing", ingredientId: xChicken, amount: 10 }],
      },
      (r) =>
        r.status === 200 &&
        // Y는 AI가 꺼져 있어 먼저 not_checked가 오거나, 켜져 있으면 X의 레시피는 not_found다
        ((r.json as { status?: string }).status === "not_checked" ||
          (r.json as { reason?: string }).reason === "not_found"),
    );
    await attack(
      "PUT 비활성화 (X 레시피)",
      "PUT",
      `/api/recipes/${xNewRecipe}/active`,
      { isActive: false },
      is200("not_found"),
    );
    await attack(
      "PUT 다시 활성화 (X가 끈 레시피)",
      "PUT",
      `/api/recipes/${xDeact.id}/active`,
      { isActive: true },
      is200("not_found"),
    );
    await attack(
      "PUT 숨기기 (X 레시피)",
      "PUT",
      `/api/recipes/${xNewRecipe}/hidden`,
      { hidden: true },
      is200("not_found"),
    );
    await attack(
      "PUT 되살리기 (X가 숨긴 레시피)",
      "PUT",
      `/api/recipes/${xHidden.id}/hidden`,
      { hidden: false },
      is200("not_found"),
    );
    await attack(
      "DELETE 완전 삭제 (X가 숨긴 레시피)",
      "DELETE",
      `/api/recipes/${xHidden.id}`,
      undefined,
      is200("not_found"),
    );
    await attack(
      "GET 기준 조합 수 (X 레시피)",
      "GET",
      `/api/recipes/${xNewRecipe}/hide-preview`,
      undefined,
      is200("not_found"),
    );
    await attack(
      "POST 레시피 추가 (X 재료 줄)",
      "POST",
      "/api/recipes",
      {
        slot: "dinner",
        name: "QA와이침입",
        mainProtein: "chicken",
        kcal: 700,
        proteinG: 60,
        ingredients: [{ kind: "existing", ingredientId: xNewIng, amount: 10 }],
      },
      isInvalidIngredient,
    );
    const yOwnRecipe = yRecipeList[0];
    const yOwnView = (await get(Y, `/api/recipes/${yOwnRecipe}`)).json as {
      view: { recipe: Record<string, unknown> };
    };
    await attack(
      "PUT 자기 레시피 수정에 X 재료 줄",
      "PUT",
      `/api/recipes/${yOwnRecipe}`,
      {
        name: yOwnView.view.recipe.name,
        mainProtein: yOwnView.view.recipe.mainProtein,
        kcal: yOwnView.view.recipe.kcal,
        proteinG: yOwnView.view.recipe.proteinG,
        ingredients: [
          {
            kind: "existing",
            ingredientId: xChicken,
            amount: 10,
            coupangQuery: "QA와이가바꿈",
          },
        ],
      },
      isInvalidIngredient,
    );
    await attack(
      "POST 재료로 계산 (X 재료)",
      "POST",
      "/api/recipes/nutrition-estimate",
      {
        ingredients: [
          { kind: "existing", ingredientId: xChicken, amount: 100 },
        ],
      },
      (r) =>
        r.status === 200 &&
        reasonOf(r) === "invalid_input" &&
        !JSON.stringify(r.json).includes('"kcal":'),
    );
    // 재료
    await attack(
      "PUT 상시 재고 (X 양파 빼기)",
      "PUT",
      `/api/staples/${xOnion}`,
      { isStaple: false },
      is200("unknown_ingredient"),
    );
    await attack(
      "PUT 상시 재고 (X 새 재료 넣기)",
      "PUT",
      `/api/staples/${xNewIng}`,
      { isStaple: true },
      is200("unknown_ingredient"),
    );
    await attack(
      "PUT 쿠팡 상품 (세션, X 닭가슴살)",
      "PUT",
      `/api/ingredients/${xChicken}/coupang-product`,
      { url: "https://www.coupang.com/vp/products/9200002", unitAmount: 1 },
      is200("unknown_ingredient"),
    );
    await attack(
      "POST 쿠팡 상품 이름 기억 (세션, X 닭가슴살, B3-55)",
      "POST",
      `/api/ingredients/${xChicken}/coupang-product/name`,
      {
        url: "https://www.coupang.com/vp/products/9100001",
        productName: "QA와이재료 이름",
      },
      is200("unknown_ingredient"),
    );
    await attack(
      "DELETE 쿠팡 상품 (세션, X 닭가슴살)",
      "DELETE",
      `/api/ingredients/${xChicken}/coupang-product`,
      undefined,
      is200("unknown_ingredient"),
    );
    // 재료 관리 (묶음 바 B3-67 8번·B3-68 7번): X의 재료 번호는 없는 재료와 같고, X의 재료·레시피 줄이 남는다(아래 X 스냅숏 비교)
    await attack(
      "GET 재료 화면 (X 닭가슴살)",
      "GET",
      `/api/ingredients/${xChicken}`,
      undefined,
      is200("not_found"),
    );
    await attack(
      "GET 재료 지우기 미리 보기 (X 닭가슴살)",
      "GET",
      `/api/ingredients/${xChicken}/delete-preview`,
      undefined,
      is200("not_found"),
    );
    await attack(
      "DELETE 재료 지우기 (X 닭가슴살)",
      "DELETE",
      `/api/ingredients/${xChicken}`,
      undefined,
      is200("not_found"),
    );
    await attack(
      "GET 단위 바꾸기 미리 보기 (X 닭가슴살)",
      "GET",
      `/api/ingredients/${xChicken}/unit-preview?unit=ml`,
      undefined,
      is200("not_found"),
    );
    await attack(
      "PUT 단위 바꾸기 (X 닭가슴살)",
      "PUT",
      `/api/ingredients/${xChicken}/unit`,
      { unit: "ml" },
      is200("not_found"),
    );
    // 관리자 (Y는 일반 사용자)
    await attack(
      "GET 관리자 사용자 목록",
      "GET",
      "/api/admin/users",
      undefined,
      notAdmin,
    );
    await attack(
      "PUT 관리자 기능 켜기 (자기)",
      "PUT",
      `/api/admin/users/${yId}/features`,
      { aiEnabled: true },
      notAdmin,
    );
    await attack(
      "POST 관리자 임시 비밀번호 (X)",
      "POST",
      `/api/admin/users/${xId}/temporary-password`,
      {},
      notAdmin,
    );
    await attack(
      "POST 관리자 승인 (Z)",
      "POST",
      `/api/admin/applicants/${zId}/approve`,
      {},
      notAdmin,
    );
    await attack(
      "POST 관리자 거절 (Z)",
      "POST",
      `/api/admin/applicants/${zId}/reject`,
      {},
      notAdmin,
    );
    // 대화 기록 (B3-37 6번)
    await attack(
      "GET 대화 읽기 (X의 대화)",
      "GET",
      `/api/conversations/${xConversation}`,
      undefined,
      is200("not_found"),
    );
    await attack(
      "POST 대화 그만두기 (X의 대화, ok지만 X의 대화는 열린 채)",
      "POST",
      `/api/conversations/${xConversation}/end`,
      {},
      (r) => r.status === 200 && okOf(r),
    );
    await attack(
      "DELETE 대화 지우기 (X의 대화, 아무것도 안 지움)",
      "DELETE",
      `/api/conversations/${xConversation}`,
      undefined,
      (r) => r.status === 200 && okOf(r),
    );
    await attack(
      "DELETE 대화 모두 지우기 (Y 자기 것만)",
      "DELETE",
      "/api/conversations",
      undefined,
      (r) => r.status === 200 && okOf(r),
    );
    await attack(
      "GET 대화 목록 (모두 지운 뒤 빈 목록)",
      "GET",
      "/api/conversations",
      undefined,
      (r) =>
        r.status === 200 &&
        JSON.stringify((r.json as { view?: unknown }).view) === "[]",
    );
    // 몸 정보 동의 둘 (B3-40 8번): X는 준비에서 ①·②에 동의했다(E2E 시험 버전). 주소에 사용자 번호가 없어 Y는 자기 동의만 바꾼다.
    // 아래에서 X의 동의 줄(종류·버전·동의 시각·거둔 시각)·표별 줄 수·/api/me가 그대로인지 본다
    await attack(
      "POST ② 몸 정보 AI 전송 동의 (Y에게 ① 없음)",
      "POST",
      "/api/me/body-ai-consent",
      { version: testVersion },
      (r) => r.status === 403 && reasonOf(r) === "body_consent_required",
    );
    // 몸 정보·몸무게 기록 (B3-41 7번): 주소에 사용자 번호가 없고 날짜만 있다. Y는 X와 같은 날짜로 부른다
    await attack(
      "PUT 몸 정보 (Y에게 ① 없음)",
      "PUT",
      "/api/body-profile",
      Y_BODY_PROFILE,
      (r) => r.status === 403 && reasonOf(r) === "body_consent_required",
    );
    await attack(
      "PUT 몸무게 기록 (X의 날짜, Y에게 ① 없음)",
      "PUT",
      `/api/weight-records/${X_WEIGHT_DATE}`,
      { weightKg: 99.9 },
      (r) => r.status === 403 && reasonOf(r) === "body_consent_required",
    );
    await attack(
      "POST 건강 앱 값 (X의 날짜, Y에게 ① 없음)",
      "POST",
      "/api/weight-records/health",
      { rows: [{ date: X_HEALTH_DATE, weightKg: 99.8 }] },
      (r) => r.status === 403 && reasonOf(r) === "body_consent_required",
    );
    await attack(
      "GET 몸 정보 (Y에게 ① 없음, X의 것 없이 빈 값)",
      "GET",
      "/api/body-profile",
      undefined,
      (r) =>
        r.status === 200 &&
        JSON.stringify((r.json as { view?: unknown }).view) ===
          JSON.stringify({
            profile: null,
            currentWeight: null,
            staleWeight: null,
          }),
    );
    await attack(
      "GET 몸무게 기록 (Y에게 ① 없음, 빈 목록)",
      "GET",
      "/api/weight-records",
      undefined,
      (r) =>
        r.status === 200 &&
        JSON.stringify((r.json as { view?: unknown }).view) === "[]",
    );
    // 공식 추천·저장 (B3-43 10번): 주소에 사용자 번호가 없다. Y는 ① 없이 X의 숫자로 저장을 부른다
    await attack(
      "GET 공식 추천 (Y에게 ① 없음, X의 몸 정보로 계산하지 않음)",
      "GET",
      "/api/body-profile/recommendation",
      undefined,
      is200("no_body_profile"),
    );
    await attack(
      "POST 공식 추천 저장 (X의 숫자 2,140·150, Y에게 ① 없음)",
      "POST",
      "/api/body-profile/recommendation/apply",
      { kcal: 2140, proteinG: 150 },
      is200("no_body_profile"),
    );
    await attack(
      "DELETE 몸무게 기록 (X의 날짜, ok지만 X의 줄은 그대로)",
      "DELETE",
      `/api/weight-records/${X_WEIGHT_DATE}`,
      undefined,
      (r) => r.status === 200 && okOf(r),
    );
    await attack(
      "POST ① 몸 정보 저장 동의 (Y 자기 것, E2E 시험 버전)",
      "POST",
      "/api/me/body-storage-consent",
      { version: testVersion },
      (r) => r.status === 200 && okOf(r),
    );
    await attack(
      "POST ② 몸 정보 AI 전송 동의 (Y는 AI 꺼짐)",
      "POST",
      "/api/me/body-ai-consent",
      { version: testVersion },
      (r) => r.status === 403 && reasonOf(r) === "ai_disabled",
    );
    await attack(
      "PUT 몸 정보 (Y 자기 것, ① 동의 뒤)",
      "PUT",
      "/api/body-profile",
      Y_BODY_PROFILE,
      (r) => r.status === 200 && okOf(r),
    );
    // Y 자기 몸 정보(1985년 여, 160 cm, 60.0 kg, 활동적, 유지)의 추천은 2,170 kcal·55 g. X의 숫자로 저장하면 바뀜 거절,
    // 자기 숫자로 저장하면 Y의 하루 기준만 바뀐다(X의 설정은 아래 스냅숏 비교). 뒤 검사가 Y의 기본 설정을 쓰므로 곧바로 되돌린다
    const isYRecommendation = (r: Res) => {
      const view = (r.json as { view?: { kcal?: number; proteinG?: number } })
        .view;
      return view?.kcal === 2170 && view?.proteinG === 55;
    };
    await attack(
      "GET 공식 추천 (Y 자기 몸 정보 → 2,170·55)",
      "GET",
      "/api/body-profile/recommendation",
      undefined,
      (r) => r.status === 200 && okOf(r) && isYRecommendation(r),
    );
    await attack(
      "POST 공식 추천 저장 (X의 숫자 2,140·150 → 바뀜, Y의 새 추천 2,170·55)",
      "POST",
      "/api/body-profile/recommendation/apply",
      { kcal: 2140, proteinG: 150 },
      (r) => is200("recommendation_changed")(r) && isYRecommendation(r),
    );
    await attack(
      "POST 공식 추천 저장 (Y 자기 숫자 2,170·55)",
      "POST",
      "/api/body-profile/recommendation/apply",
      { kcal: 2170, proteinG: 55 },
      (r) => r.status === 200 && okOf(r),
    );
    const ySettingsApplied = (await get(Y, "/api/settings")).json as {
      view: Record<string, unknown>;
    };
    check(
      "7",
      "Y 공식 추천 저장 뒤 Y의 하루 기준만 2,170·55 (치팅 칸은 그대로)",
      ySettingsApplied.view.dailyKcal === 2170 &&
        ySettingsApplied.view.dailyProteinG === 55 &&
        ySettingsApplied.view.cheatWeekday === yView0.cheatWeekday &&
        ySettingsApplied.view.cheatSlot === yView0.cheatSlot,
      ySettingsApplied.view,
    );
    const yRestore = await call(Y, "PUT", "/api/settings", {
      dailyKcal: yView0.dailyKcal,
      dailyProteinG: yView0.dailyProteinG,
      cheatWeekday: yView0.cheatWeekday,
      cheatSlot: yView0.cheatSlot,
    });
    check("7", "Y 하루 기준을 기본값으로 되돌림", okOf(yRestore), yRestore);
    // 건강 앱 값 (B3-46 8번): X의 날짜로 보내도 Y 자기 줄만 생긴다. 바로 아래 PUT이 이 줄을 직접으로 바꾼다(아래 GET이 한 줄로 확인)
    await attack(
      "POST 건강 앱 값 (X와 같은 날짜, Y 자기 줄)",
      "POST",
      "/api/weight-records/health",
      { rows: [{ date: X_WEIGHT_DATE, weightKg: 99.8, bodyFatPct: 30 }] },
      (r) =>
        r.status === 200 &&
        JSON.stringify(r.json) ===
          JSON.stringify({ ok: true, saved: 1, unchanged: 0, skipped: 0 }),
    );
    await attack(
      "PUT 몸무게 기록 (X와 같은 날짜, Y 자기 줄)",
      "PUT",
      `/api/weight-records/${X_WEIGHT_DATE}`,
      { weightKg: 99.9 },
      (r) => r.status === 200 && okOf(r),
    );
    await attack(
      "DELETE 몸무게 기록 (X와 같은 오늘 날짜, Y 자기 줄만)",
      "DELETE",
      `/api/weight-records/${TODAY}`,
      undefined,
      (r) => r.status === 200 && okOf(r),
    );
    await attack(
      "GET 몸무게 기록 (Y 자기 줄 하나만)",
      "GET",
      "/api/weight-records",
      undefined,
      (r) =>
        r.status === 200 &&
        JSON.stringify((r.json as { view?: unknown }).view) ===
          JSON.stringify([
            {
              date: X_WEIGHT_DATE,
              weightKg: 99.9,
              skeletalMuscleKg: null,
              bodyFatPct: null,
              source: "manual",
            },
          ]),
    );
    // 지운 날 (B3-65 3번): X가 지운 날짜라도 Y의 건강 앱 값은 Y 자기 줄로 저장된다. 뒤의 줄 수가 그대로이게 Y가 다시 지운다
    await attack(
      "POST 건강 앱 값 (X가 지운 날짜, Y 자기 줄은 저장됨)",
      "POST",
      "/api/weight-records/health",
      { rows: [{ date: X_DELETED_DATE, weightKg: 61.2 }] },
      (r) =>
        r.status === 200 &&
        JSON.stringify(r.json) ===
          JSON.stringify({ ok: true, saved: 1, unchanged: 0, skipped: 0 }),
    );
    await attack(
      "DELETE 몸무게 기록 (X가 지운 날짜, Y 자기 줄만)",
      "DELETE",
      `/api/weight-records/${X_DELETED_DATE}`,
      undefined,
      (r) => r.status === 200 && okOf(r),
    );
    await attack(
      "DELETE ② 거두기 (Y 자기 것만)",
      "DELETE",
      "/api/me/body-ai-consent",
      undefined,
      (r) => r.status === 200 && okOf(r),
    );
    await attack(
      "DELETE ① 거두기 (Y 자기 것만, 몸 정보 지우기)",
      "DELETE",
      "/api/me/body-storage-consent",
      undefined,
      (r) => r.status === 200 && okOf(r),
    );
    // 말로 시키기 기록 동의 (B3-75 5번): 주소에 사용자 번호가 없어 Y는 자기 동의만 바꾼다. X는 준비에서 켰다
    await attack(
      "POST 기록 동의 (Y는 AI 꺼짐)",
      "POST",
      "/api/me/assistant-log-consent",
      { version: testVersion },
      (r) => r.status === 403 && reasonOf(r) === "ai_disabled",
    );
    await attack(
      "DELETE 기록 동의 끄기 (Y 자기 것만, X의 동의·기록은 그대로)",
      "DELETE",
      "/api/me/assistant-log-consent",
      undefined,
      (r) => r.status === 200 && okOf(r),
    );
    await attack(
      "GET 관리자 신청자 목록",
      "GET",
      "/api/admin/applicants",
      undefined,
      notAdmin,
    );
    // 확장 연결 주소는 없어졌다 (라-4 B3-53): Y의 세션으로 불러도 404이고 아무것도 생기지 않는다
    await attack(
      "POST 확장 연결 코드 (PC·옛 앱 {})",
      "POST",
      "/api/extension/pairing-code",
      {},
      (r) => r.status === 404 && reasonOf(r) === "unknown_endpoint",
    );
    await attack(
      "POST 확장 연결 코드 (Safari)",
      "POST",
      "/api/extension/pairing-code",
      { client: "safari" },
      (r) => r.status === 404 && reasonOf(r) === "unknown_endpoint",
    );
    await attack(
      "DELETE 확장 토큰을 세션으로",
      "DELETE",
      "/api/extension/token",
      undefined,
      (r) => r.status === 404 && reasonOf(r) === "unknown_endpoint",
    );
    // 쿠팡 위험 안내 동의 (B3-50 1번): 자동 담기가 꺼진 Y는 버전이 맞아도 거절되고 줄이 생기지 않는다
    await attack(
      "POST 위험 안내 동의 (자동 담기 꺼짐)",
      "POST",
      "/api/extension/auto-cart-consent",
      { version: "e2e-test" },
      (r) => r.status === 403 && reasonOf(r) === "auto_cart_disabled",
    );
    for (const a of yAttack) {
      const hits = scan(a.res.json, foreignForY, null);
      check("7", `Y ${a.name}`, a.expect(a.res) && hits.length === 0, {
        res: a.res,
        hits,
      });
    }
    const x7Diff = diffKeys(xSnap7, await snapshot(X, xRecipeList));
    check(
      "7",
      "Y의 직접 호출 뒤 X의 데이터(앱이 읽는 모든 GET)가 그대로",
      x7Diff.length === 0,
      x7Diff,
    );
    const xRowsAfter7 = await countRowsOf(xId);
    const xConsentsAfter7 = await consentRowsOf(xId);
    check(
      "7",
      "Y의 동의 주소 뒤 X의 동의 줄(AI·①·②, 버전·동의 시각·거둔 시각)이 그대로이고 ①·②가 거두지 않은 채",
      testVersion !== null &&
        JSON.stringify(xConsentsBefore7) === JSON.stringify(xConsentsAfter7) &&
        ["body_storage", "body_ai"].every((kind) =>
          xConsentsAfter7.some(
            (row) => row.kind === kind && row.withdrawn_at === null,
          ),
        ),
      { xConsentsBefore7, xConsentsAfter7 },
    );
    const xMe7 = (await get(X, "/api/me")).json as {
      me: {
        bodyConsent: { storage: { status: string }; ai: { status: string } };
      };
    };
    check(
      "7",
      "Y의 동의 주소 뒤 X의 /api/me bodyConsent는 둘 다 agreed",
      xMe7.me.bodyConsent.storage.status === "agreed" &&
        xMe7.me.bodyConsent.ai.status === "agreed",
      xMe7.me.bodyConsent,
    );
    check(
      "7",
      "Y의 직접 호출 뒤 X의 표별 줄 수가 그대로",
      JSON.stringify(xRowsBefore7) === JSON.stringify(xRowsAfter7),
      {
        xRowsBefore7,
        xRowsAfter7,
      },
    );
    check(
      "7",
      `Y의 직접 호출(기록 동의 끄기·대화 기록 지우기 포함) 앞뒤로 X의 말로 시키기 기록 줄 수가 같다 (${xRowsBefore7.assistant_logs} → ${xRowsAfter7.assistant_logs}줄)`,
      xRowsBefore7.assistant_logs >= 1 &&
        xRowsBefore7.assistant_logs === xRowsAfter7.assistant_logs,
      {
        before: xRowsBefore7.assistant_logs,
        after: xRowsAfter7.assistant_logs,
      },
    );
    const xCoupangDb = await sql<{ url: string }>(
      `select url from ingredient_coupang_products where ingredient_id = $1`,
      [xChicken],
    );
    check(
      "7",
      "X 닭가슴살 쿠팡 상품은 9100001 그대로",
      xCoupangDb[0]?.url.includes("9100001") === true,
      xCoupangDb,
    );
    const xQueryDb = await sql<{ coupang_query: string }>(
      `select coupang_query from ingredients where id = $1`,
      [xChicken],
    );
    check(
      "7",
      "X 닭가슴살 쿠팡 검색어가 Y의 값으로 바뀌지 않았다",
      !String(xQueryDb[0]?.coupang_query).includes("QA와이"),
      xQueryDb,
    );

    // ── 9번: 확장. Y(자동 담기 꺼짐)는 연결 못 함 → 위 7번. 켜 주면 자기 것만 ──
    const featOn = await call(X, "PUT", `/api/admin/users/${yId}/features`, {
      autoCartEnabled: true,
    });
    check("9", "심바가 Y 자동 담기 켬", okOf(featOn), featOn);
    const yAppX = await get(Y, `/api/weeks/${W_XONLY}/shopping-list`);
    const yAppXBody = yAppX.json as {
      view: { list: null };
      autoCart?: { state: string };
    };
    check(
      "9",
      "Y 앱(켜짐)으로 X만 확정한 주 장보기 → list null, autoCart는 Y 것",
      yAppX.status === 200 &&
        yAppXBody.view.list === null &&
        yAppXBody.autoCart?.state === "consent_required" &&
        scan(yAppX.json, foreignForY, null).length === 0,
      yAppX,
    );
    const yOldToken = await call(
      null,
      "GET",
      `/api/weeks/${W}/shopping-list`,
      undefined,
      { authorization: `Bearer ${"y".repeat(43)}` },
    );
    check(
      "9",
      "옛 확장 토큰 모양(Bearer)만으로 장보기 → 401 (확장 토큰은 B3-53으로 없어짐)",
      yOldToken.status === 401,
      yOldToken,
    );

    // ── Y의 행동 (1번 반대 방향, 2번) ──
    const yRegen = await call(Y, "POST", `/api/weeks/${W}/plan/regenerate`, {});
    check("1-Y", "Y 새로 짜기 ok", okOf(yRegen), yRegen);
    let yPlan = await planOf(Y, W);
    const ySwapCell = swappable(yPlan, ["2026-12-10/dinner"]);
    const ySwap = await call(
      Y,
      "PUT",
      `/api/meals/${ySwapCell?.date}/${ySwapCell?.slot}/recipe`,
      {
        recipeId: ySwapCell?.swapCandidates[0]?.recipe.id,
      },
    );
    check("1-Y", "Y 교체 ok", okOf(ySwap), ySwap);
    const yOut = await call(Y, "PUT", "/api/meals/2026-12-10/dinner/out", {
      kind: "skip",
    });
    check("1-Y", "Y 스킵 표시 ok (12-10 저녁)", okOf(yOut), yOut);
    yPlan = await planOf(Y, W);
    const yRateSlot =
      cell(yPlan, "2026-12-08", "dinner")?.kind === "recipe"
        ? "dinner"
        : "lunch";
    const yRate = await call(
      Y,
      "PUT",
      `/api/meals/2026-12-08/${yRateSlot}/rating`,
      { rating: "meh" },
    );
    check("1-Y", "Y 평가 ok", okOf(yRate), yRate);
    const yConfirm = await call(Y, "POST", `/api/weeks/${W}/plan/confirm`, {});
    check("1-Y", "Y 확정 ok", okOf(yConfirm), yConfirm);
    // B3-83 1번 (BUG-BA10-1): X·Y 둘 다 12-07 주 식단이 있다. 12-14 주를 짤 때 넘기는 최근 사용 횟수는 각자의 식단만 센다
    const xRecent = await recentMenuCountsOf(xId, W_NEXT);
    const yRecent = await recentMenuCountsOf(yId, W_NEXT);
    const xOwnCount = await countMenusOf([xId], W_NEXT);
    const yOwnCount = await countMenusOf([yId], W_NEXT);
    const bothCount = await countMenusOf([xId, yId], W_NEXT);
    const sameCounts = (a: Record<string, number>, b: Record<string, number>) =>
      JSON.stringify(Object.entries(a).sort()) ===
      JSON.stringify(Object.entries(b).sort());
    check(
      "1-Y",
      "12-14 주 생성에 넘기는 최근 사용 횟수(loadRecentMenuCounts)는 X·Y 각자의 식단만 센다 (B3-83 1번, 둘을 합친 횟수와 다름)",
      Object.keys(xOwnCount).length > 0 &&
        Object.keys(yOwnCount).length > 0 &&
        !sameCounts(xOwnCount, bothCount) &&
        !sameCounts(yOwnCount, bothCount) &&
        sameCounts(xRecent, xOwnCount) &&
        sameCounts(yRecent, yOwnCount),
      { xRecent, xOwnCount, yRecent, yOwnCount, bothCount },
    );
    const yItems = (await shoppingItems(Y, W)) ?? [];
    // 2번: 같은 이름 재료 — X가 체크한 n1이 Y 목록에 있으면 Y에서는 체크 안 됨이어야 한다
    const yN1Item = yItems.find((i) => i.name === n1);
    check(
      "2",
      `같은 이름 재료 "${n1}": X는 집에 있음, Y 목록에서는 체크 안 됨`,
      yN1Item === undefined || yN1Item.haveAtHome === false,
      yN1Item,
    );
    const n2Item = yItems.find(
      (i) => i.name !== n1 && xItems.some((xi) => xi.name === i.name),
    ) as ShoppingItem;
    const yCheck = await call(
      Y,
      "PUT",
      `/api/weeks/${W}/shopping-checks/${n2Item.ingredientId}`,
      { haveAtHome: true },
    );
    check(
      "1-Y",
      `Y 장보기 "${n2Item.name}" 집에 있음 ok`,
      okOf(yCheck),
      yCheck,
    );
    const yChicken = await ingredientIdByName(Y, "닭가슴살");
    const yAdd = await call(
      Y,
      "POST",
      "/api/recipes",
      {
        slot: "dinner",
        name: "QA와이레시피",
        mainProtein: "chicken",
        kcal: 650,
        proteinG: 55,
        ingredients: [
          { kind: "existing", ingredientId: yChicken, amount: 150 },
          {
            kind: "new",
            name: "QA엑스재료",
            category: "veg_seasoning",
            unit: "g",
            coupangQuery: "",
            amount: 30,
          },
          {
            kind: "new",
            name: "QA와이재료",
            category: "veg_seasoning",
            unit: "g",
            coupangQuery: "",
            amount: 30,
          },
        ],
      },
      { "Idempotency-Key": SHARED_IDEMPOTENCY_KEY },
    );
    check(
      "1-Y",
      "Y 레시피 추가 ok — X와 같은 중복 방지 키, X와 같은 새 재료 이름(QA엑스재료)도 Y 것으로 만들어짐",
      okOf(yAdd) && (yAdd.json as { recipeId: number }).recipeId !== xNewRecipe,
      yAdd,
    );
    const yDeactRes = await call(
      Y,
      "PUT",
      `/api/recipes/${yRecipeList[1]}/active`,
      { isActive: false },
    );
    check("1-Y", "Y 레시피 비활성화 ok", okOf(yDeactRes), yDeactRes);
    const yBeansprout = await ingredientIdByName(Y, "숙주");
    const yStaple = await call(Y, "PUT", `/api/staples/${yBeansprout}`, {
      isStaple: true,
    });
    check("1-Y", "Y 상시 재고 숙주 넣기 ok", okOf(yStaple), yStaple);
    const yCoupang = await call(
      Y,
      "PUT",
      `/api/ingredients/${yChicken}/coupang-product`,
      { url: "https://www.coupang.com/vp/products/9200002", unitAmount: 500 },
    );
    check(
      "1-Y",
      "Y 쿠팡 상품 저장 ok (앱 세션, 닭가슴살)",
      okOf(yCoupang),
      yCoupang,
    );
    const ys = [
      await call(Y, "PUT", "/api/settings", {
        dailyKcal: 1900,
        dailyProteinG: 150,
        cheatWeekday: "fri",
        cheatSlot: "lunch",
      }),
      await call(Y, "PUT", "/api/settings/disliked-ingredients", {
        text: "QA와이싫어함 가지",
      }),
      await call(Y, "PUT", "/api/settings/nutrition-extra", {
        dailyCarbG: 140,
        dailyFatG: 45,
      }),
      await call(Y, "PUT", "/api/settings/rating-reminders", {
        lunch: { enabled: false, time: "12:00" },
        dinner: { enabled: true, time: "19:00" },
      }),
    ];
    check("1-Y", "Y 설정 4가지 저장 ok", ys.every(okOf), ys);

    // Y 기억해 둔 일정 + AI로 X 것 건드리기: 심바가 Y AI를 잠시 켜고 Y가 동의
    const aiOn = await call(X, "PUT", `/api/admin/users/${yId}/features`, {
      aiEnabled: true,
    });
    const yConsent = await call(Y, "POST", "/api/me/ai-consent", {
      version: AI_CONSENT_VERSION,
    });
    check(
      "준비",
      "Y AI 잠시 켜기·동의",
      okOf(aiOn) && yConsent.status === 200,
      [aiOn, yConsent],
    );
    const yRemember = await proposeAndApply(
      Y,
      "다음 주 목요일 점심 스킵",
      W_NEXT,
    );
    check(
      "1-Y",
      "Y 기억해 둔 일정 (12-17 점심 스킵) 적용 ok",
      yRemember.apply !== null && okOf(yRemember.apply),
      yRemember,
    );

    const xSnapAi = await snapshot(X, xRecipeList);
    // 되묻기 대화 (B3-38 10번): Y가 X의 대화 번호로 이어 말하기·적용 → not_found, X의 대화는 그대로
    const xConversationBefore = await sql<{
      state: string;
      turn_count: number;
    }>("select state, turn_count from conversations where id = $1", [
      xConversation,
    ]);
    addScriptEntry("QA와이가 엑스 대화에", [
      [
        {
          name: "propose_mark_meal_out",
          input: { date: "2026-12-10", slot: "dinner", kind: "eat_out" },
        },
      ],
      [],
    ]);
    const yToX = await sayTo(
      Y,
      xConversation,
      "QA와이가 엑스 대화에",
      "qa3-01-Y-attack-0001",
    );
    check(
      "7",
      "Y가 X의 대화 번호로 이어 말하기 → 200 not_found",
      yToX.status === 200 && reasonOf(yToX) === "not_found",
      yToX,
    );
    const yApplyToX = await call(Y, "POST", "/api/assistant/proposals/apply", {
      lines: [
        {
          action: {
            type: "mark_meal_out",
            date: "2026-12-10",
            slot: "dinner",
            kind: "eat_out",
          },
          basis: { before: "x", after: "y" },
        },
      ],
      conversationId: xConversation,
    });
    check(
      "7",
      "Y가 X의 대화 번호로 적용 → 200 not_found (아무것도 저장 안 함)",
      yApplyToX.status === 200 && reasonOf(yApplyToX) === "not_found",
      yApplyToX,
    );
    const xConversationAfter = await sql<{
      state: string;
      turn_count: number;
    }>("select state, turn_count from conversations where id = $1", [
      xConversation,
    ]);
    check(
      "7",
      "X의 대화는 열린 채 2턴 그대로 (Y의 그만두기·이어 말하기·적용 뒤)",
      JSON.stringify(xConversationBefore) ===
        JSON.stringify(xConversationAfter) &&
        xConversationAfter[0]?.state === "open" &&
        Number(xConversationAfter[0]?.turn_count) === 2,
      { before: xConversationBefore, after: xConversationAfter },
    );
    const yByName = await propose(Y, "엑스 것 건드리기", W);
    const yByNameHits = scan(yByName.json, foreignForY, null).filter(
      (h) => !h.startsWith("표시"),
    );
    const yByNameLines =
      (yByName.json as { proposal?: { lines: Line[] } }).proposal?.lines ?? [];
    check(
      "7",
      "Y AI가 X의 레시피·재료 이름으로 비활성화·상시 재고·검색어·수정을 시켜도 줄이 생기지 않고(사유만) X의 번호가 응답에 없다",
      yByName.status === 200 &&
        yByNameLines.filter((l) => l.preview.basis !== null).length === 0 &&
        yByNameHits.length === 0,
      { json: yByName.json, hits: yByNameHits },
    );
    addScriptEntry("엑스 번호 건드리기", [
      [
        {
          name: "propose_swap_meal",
          input: { date: "2026-12-12", slot: "lunch", recipeId: xNewRecipe },
        },
        {
          name: "propose_shopping_check",
          input: { weekStart: W, ingredientId: xN1, haveAtHome: false },
        },
        {
          name: "propose_shopping_check",
          input: { weekStart: W_XONLY, ingredientId: xN1, haveAtHome: true },
        },
        {
          name: "propose_rate_meal",
          input: { date: "2026-12-22", slot: "lunch", rating: "meh" },
        },
        { name: "propose_confirm_week", input: { weekStart: W_XONLY } },
      ],
      [],
    ]);
    const yById = await propose(Y, "엑스 번호 건드리기", W);
    const yByIdLines =
      (yById.json as { proposal?: { lines: Line[] } }).proposal?.lines ?? [];
    check(
      "7",
      "Y AI가 X의 레시피·재료 번호와 X만 있는 주를 넣어도 적용할 줄이 없고 X의 이름이 응답에 없다",
      yById.status === 200 &&
        yByIdLines.filter((l) => l.preview.basis !== null).length === 0 &&
        scan(yById.json, foreignForY, null).filter((h) => h.startsWith("표시"))
          .length === 0,
      yById.json,
    );
    // 미리 보기를 거치지 않고 꾸민 적용 줄
    const forged = [
      {
        type: "swap_meal",
        date: "2026-12-12",
        slot: "lunch",
        recipeId: xNewRecipe,
      },
      {
        type: "set_shopping_check",
        weekStart: W,
        ingredientId: xN1,
        haveAtHome: false,
      },
      { type: "set_recipe_active", recipeId: xNewRecipe, isActive: false },
      { type: "set_staple", ingredientId: xOnion, isStaple: false },
      {
        type: "set_ingredient_query",
        ingredientId: xChicken,
        coupangQuery: "QA와이가바꿈",
      },
      { type: "confirm_week", weekStart: W_XONLY },
    ];
    for (const action of forged) {
      const r = await call(Y, "POST", "/api/assistant/proposals/apply", {
        lines: [{ action, basis: { before: "x", after: "y" } }],
      });
      check(
        "7",
        `Y 꾸민 적용 줄 ${action.type} → 저장 안 됨`,
        (r.status === 200 && (r.json as { ok: boolean }).ok === false) ||
          r.status === 400,
        r,
      );
    }
    // 대화로 몸 정보 (B3-44): Y가 ① 없이 → ①만 → ①·② 순서로 같은 말을 보낸다. 몸 정보 도구는 body_info를 알린 요청에만 간다.
    // X에는 몸 정보(1991·175·75)와 몸무게(76.2·33.1)가 있다. Y의 응답에 그 값이 없고, Y의 적용은 Y의 줄만 만든다
    const xRowsBeforeBody = await countRowsOf(xId);
    const proposeBody = (text: string) =>
      call(Y, "POST", "/api/assistant/proposals", {
        text,
        viewedWeek: W,
        selectedDay: null,
        features: [CONVERSATION_FEATURE, BODY_INFO_FEATURE],
      });
    const xBodyValues = ["76.2", "33.1", "1991", "2140"];
    const hasXBody = (r: Res) =>
      xBodyValues.some((value) => JSON.stringify(r.json).includes(value));
    addScriptEntry("QA와이 몸무게 61.3", [
      [
        {
          name: "propose_record_weight",
          input: {
            date: SERVER_TODAY,
            weightKg: 61.3,
            skeletalMuscleKg: null,
          },
        },
      ],
      [],
    ]);
    addScriptEntry("QA와이 기준 다시 계산", [
      [{ name: "propose_recalculate_daily_standard", input: {} }],
      [],
    ]);
    const yBodyNoStorage = await proposeBody("QA와이 몸무게 61.3");
    const yBodyNoStorageProposal = (
      yBodyNoStorage.json as {
        proposal?: { lines: Line[]; notes: { reason: string }[] };
      }
    ).proposal;
    check(
      "7",
      "Y ① 없이 대화로 몸무게 → 줄 없이 사유 body_consent_required, X의 몸 정보 값이 응답에 없다",
      yBodyNoStorage.status === 200 &&
        yBodyNoStorageProposal?.lines.length === 0 &&
        yBodyNoStorageProposal.notes.some(
          (n) => n.reason === "body_consent_required",
        ) &&
        !hasXBody(yBodyNoStorage),
      yBodyNoStorage,
    );
    const yBodyStorage = await call(Y, "POST", "/api/me/body-storage-consent", {
      version: testVersion,
    });
    const yBodyNoAi = await proposeBody("QA와이 몸무게 61.3");
    check(
      "7",
      "Y ①만 → 대화로 몸무게는 200 body_ai_consent_required, X의 값이 응답에 없다",
      okOf(yBodyStorage) &&
        yBodyNoAi.status === 200 &&
        reasonOf(yBodyNoAi) === "body_ai_consent_required" &&
        !hasXBody(yBodyNoAi),
      [yBodyStorage, yBodyNoAi],
    );
    const yBodyAiConsent = await call(Y, "POST", "/api/me/body-ai-consent", {
      version: testVersion,
    });
    const yRecalc = await proposeBody("QA와이 기준 다시 계산");
    check(
      "7",
      "Y ①·② 뒤 기준 다시 계산 → Y 몸 정보가 없어 사유 no_body_profile (X의 몸 정보로 계산하지 않음)",
      okOf(yBodyAiConsent) &&
        yRecalc.status === 200 &&
        (
          yRecalc.json as { proposal?: { notes: { reason: string }[] } }
        ).proposal?.notes.some((n) => n.reason === "no_body_profile") ===
          true &&
        !hasXBody(yRecalc),
      [yBodyAiConsent, yRecalc],
    );
    const yBodyWeight = await proposeAndApplyBody("QA와이 몸무게 61.3");
    const yBodyRows = await countRowsOf(yId);
    check(
      "7",
      "Y ①·② 뒤 대화로 몸무게 61.3 적용 ok → Y의 몸무게 기록 1줄, 응답에 X의 값 없음",
      yBodyWeight.apply !== null &&
        okOf(yBodyWeight.apply) &&
        yBodyRows.weight_records === 1 &&
        !hasXBody(yBodyWeight.proposal),
      [yBodyWeight, yBodyRows],
    );
    const yBodyWithdraw = [
      await call(Y, "DELETE", "/api/me/body-ai-consent"),
      await call(Y, "DELETE", "/api/me/body-storage-consent"),
    ];
    const yBodyRowsAfter = await countRowsOf(yId);
    const xRowsAfterBody = await countRowsOf(xId);
    check(
      "7",
      "Y ①·② 거두기 → Y 몸 정보 줄 없음, X의 표별 줄 수 그대로",
      yBodyWithdraw.every(okOf) &&
        yBodyRowsAfter.weight_records === 0 &&
        yBodyRowsAfter.body_profiles === 0 &&
        JSON.stringify(xRowsBeforeBody) === JSON.stringify(xRowsAfterBody),
      { yBodyWithdraw, yBodyRowsAfter, xRowsBeforeBody, xRowsAfterBody },
    );
    check(
      "7",
      `Y ①·② 거두기 앞뒤로 X의 말로 시키기 기록 줄 수가 같다 (${xRowsBeforeBody.assistant_logs} → ${xRowsAfterBody.assistant_logs}줄)`,
      xRowsBeforeBody.assistant_logs >= 1 &&
        xRowsBeforeBody.assistant_logs === xRowsAfterBody.assistant_logs,
      {
        before: xRowsBeforeBody.assistant_logs,
        after: xRowsAfterBody.assistant_logs,
      },
    );
    const aiDiff = diffKeys(xSnapAi, await snapshot(X, xRecipeList));
    check("7", "Y AI 시도 뒤 X의 데이터가 그대로", aiDiff.length === 0, aiDiff);
    const aiOff = await call(X, "PUT", `/api/admin/users/${yId}/features`, {
      aiEnabled: false,
    });
    check("준비", "Y AI 다시 끄기", okOf(aiOff), aiOff);

    // ── 1번 반대: X로 모든 읽기 주소를 보고 Y의 것이 없다 ──
    const foreignForX: Foreign = {
      recipes: await idsOf("recipes", yId),
      ingredients: await idsOf("ingredients", yId),
      markers: Y_MARKERS,
    };
    sweep(
      "1",
      "X",
      await readAll(X, [...(await idsOf("recipes", xId))]),
      foreignForX,
    );
    const xPlanNow = await planOf(X, W);
    check(
      "1",
      "X의 12-10 저녁은 스킵이 아니다 (Y의 스킵이 옮지 않음)",
      cell(xPlanNow, "2026-12-10", "dinner")?.kind !== "skip",
      cell(xPlanNow, "2026-12-10", "dinner")?.kind,
    );
    const xSetNow = (
      (await get(X, "/api/settings")).json as { view: Record<string, unknown> }
    ).view;
    check(
      "1",
      "X 설정은 X가 넣은 값 그대로 (2100/170/토 저녁, QA엑스싫어함, 155/52, 13:30)",
      xSetNow.dailyKcal === 2100 &&
        xSetNow.cheatWeekday === "sat" &&
        xSetNow.dislikedIngredients === "QA엑스싫어함 오이" &&
        xSetNow.dailyCarbG === 155 &&
        JSON.stringify(xSetNow.ratingReminders) ===
          JSON.stringify({
            lunch: { enabled: true, time: "13:30" },
            dinner: { enabled: false, time: "20:30" },
          }),
      xSetNow,
    );
    const xRemNow = await get(X, "/api/remembered-meals");
    check(
      "1",
      "X의 기억은 12-16 저녁 하나 (Y의 12-17 점심 없음, Y의 DELETE로 지워지지 않음)",
      JSON.stringify(xRemNow.json).includes("2026-12-16") &&
        !JSON.stringify(xRemNow.json).includes("2026-12-17"),
      xRemNow.json,
    );
    const yRemNow = await get(Y, "/api/remembered-meals");
    check(
      "1",
      "Y의 기억은 12-17 점심 하나 (X의 12-16 없음)",
      JSON.stringify(yRemNow.json).includes("2026-12-17") &&
        !JSON.stringify(yRemNow.json).includes("2026-12-16"),
      yRemNow.json,
    );

    // ── 2번: 같은 주, 같은 이름 재료의 확정·체크·상시 재고가 따로 ──
    const xItemsNow = (await shoppingItems(X, W)) ?? [];
    const yItemsNow = (await shoppingItems(Y, W)) ?? [];
    const xN1Now = xItemsNow.find((i) => i.name === n1);
    const xN2Now = xItemsNow.find((i) => i.name === n2Item.name);
    const yN2Now = yItemsNow.find((i) => i.name === n2Item.name);
    const yN1Now = yItemsNow.find((i) => i.name === n1);
    check(
      "2",
      "둘 다 12-07 주 확정 (각자 확정)",
      xPlanNow?.status === "confirmed" &&
        (await planOf(Y, W))?.status === "confirmed",
      null,
    );
    check(
      "2",
      `체크: X "${n1}" 참·Y "${n1}" 거짓, Y "${n2Item.name}" 참·X "${n2Item.name}" 거짓`,
      xN1Now?.haveAtHome === true &&
        (yN1Now === undefined || yN1Now.haveAtHome === false) &&
        yN2Now?.haveAtHome === true &&
        (xN2Now === undefined || xN2Now.haveAtHome === false),
      { xN1Now, yN1Now, xN2Now, yN2Now },
    );
    const staplesOf = async (who: User) =>
      (
        (await get(who, "/api/staples")).json as {
          view: { staples: { name: string }[] };
        }
      ).view.staples.map((s) => s.name);
    const xSt = await staplesOf(X);
    const ySt = await staplesOf(Y);
    check(
      "2",
      "상시 재고: X는 양파 있음·숙주 없음, Y는 숙주 있음·양파 없음",
      xSt.includes("양파") &&
        !xSt.includes("숙주") &&
        ySt.includes("숙주") &&
        !ySt.includes("양파"),
      { xSt, ySt },
    );
    const xChickenItem = xItemsNow.find((i) => i.ingredientId === xChicken);
    const yChickenItem = yItemsNow.find((i) => i.ingredientId === yChicken);
    check(
      "2",
      "쿠팡 상품: 같은 닭가슴살인데 X는 9100001, Y는 9200002 (목록에 있을 때)",
      (xChickenItem === undefined ||
        xChickenItem.coupangProduct?.url.includes("9100001") === true) &&
        (yChickenItem === undefined ||
          yChickenItem.coupangProduct?.url.includes("9200002") === true),
      { x: xChickenItem?.coupangProduct, y: yChickenItem?.coupangProduct },
    );
    const sameName = await sql<{ n: string }>(
      `select count(*) n from ingredients where name = 'QA엑스재료'`,
    );
    check(
      "2",
      "같은 새 재료 이름(QA엑스재료)을 X와 Y가 따로 가진다 (2줄)",
      Number(sameName[0].n) === 2,
      sameName,
    );
    const consentKinds = async (userId: string) =>
      (
        await sql<{ version: string }>(
          "select version from consent_records where user_id = $1 and kind = 'auto_cart' order by id",
          [userId],
        )
      ).map((row) => row.version);
    // 쿠팡 위험 안내 동의 (B3-50): Y(켜짐)가 앱으로 동의하면 Y만 on이 되고 X는 그대로 동의 필요다
    const yCartConsentBad = await call(
      Y,
      "POST",
      "/api/extension/auto-cart-consent",
      { version: "2000-01-01" },
    );
    check(
      "9",
      "Y 앱 위험 안내 동의, 받지 않는 버전 → 400 invalid_input",
      yCartConsentBad.status === 400 &&
        reasonOf(yCartConsentBad) === "invalid_input",
      yCartConsentBad,
    );
    const yCartConsent = await call(
      Y,
      "POST",
      "/api/extension/auto-cart-consent",
      { version: "e2e-test" },
    );
    check(
      "9",
      "Y 앱 위험 안내 동의 (E2E 시험 버전) → ok",
      yCartConsent.status === 200 && okOf(yCartConsent),
      yCartConsent,
    );
    const yConsentRows = await consentKinds(yId);
    const xConsentRows = await consentKinds(xId);
    check(
      "9",
      "위험 안내 동의 줄은 Y에게만 하나 (X에게 없음)",
      JSON.stringify(yConsentRows) === JSON.stringify(["e2e-test"]) &&
        xConsentRows.length === 0,
      { yConsentRows, xConsentRows },
    );

    // 앱 세션의 자동 담기 상태 (B3-54, api-v3 12.1·12.2): Safari와 같은 규칙, 사람마다 따로
    const appAutoCartOf = async (who: User) =>
      (
        (await get(who, `/api/weeks/${W}/shopping-list`)).json as {
          autoCart?: { state: string };
        }
      ).autoCart?.state;
    const appStates = { x: await appAutoCartOf(X), y: await appAutoCartOf(Y) };
    check(
      "9",
      "앱 세션 autoCart: X(켜짐·동의 없음) consent_required, Y(앱으로 동의) on",
      appStates.x === "consent_required" && appStates.y === "on",
      appStates,
    );
    const xAppItems = (await shoppingItems(X, W)) ?? [];
    check(
      "9",
      "앱 세션 장보기는 consent_required여도 채울 수량을 빼지 않는다 (X 목록 그대로)",
      JSON.stringify(xAppItems) === JSON.stringify(xItemsNow),
      null,
    );
    const xAppConsent = await call(
      X,
      "POST",
      "/api/extension/auto-cart-consent",
      { version: "e2e-test" },
    );
    check(
      "9",
      "X 앱 세션(쿠키)으로 위험 안내 동의 → ok",
      xAppConsent.status === 200 && okOf(xAppConsent),
      xAppConsent,
    );
    const afterAppConsent = {
      xApp: await appAutoCartOf(X),
      yApp: await appAutoCartOf(Y),
      xRows: await consentKinds(xId),
      yRows: await consentKinds(yId),
    };
    check(
      "9",
      "X 앱 동의 뒤 X 앱 on, Y는 그대로, 동의 줄은 각자 하나",
      afterAppConsent.xApp === "on" &&
        afterAppConsent.yApp === "on" &&
        JSON.stringify(afterAppConsent.xRows) ===
          JSON.stringify(["e2e-test"]) &&
        JSON.stringify(afterAppConsent.yRows) === JSON.stringify(["e2e-test"]),
      afterAppConsent,
    );
    const xNameItem = xAppItems.find((i) => i.ingredientId === xChicken);
    check(
      "9",
      "X 앱 장보기의 닭가슴살 상품 이름은 X가 저장한 이름 (목록에 있을 때)",
      xNameItem === undefined ||
        (xNameItem.coupangProduct as { productName?: string } | null)
          ?.productName === "QA엑스쿠팡상품",
      xNameItem?.coupangProduct,
    );

    return { xId, yId };
  }

  /**
   * 새 메뉴 추천과 AI 다시 동의의 X·Y 섞임 (C-34, BUG-QA308-1). vitest "B3-69 7번: 두 사용자"·"B3-71 6번: 두 사용자"를
   * 빌드한 서버에서 다시 본다. 가짜 AI 대본만 쓴다.
   * - 추천은 싫어하는 재료가 있으면 판정 AI(menu-dislike-judge)를 부르는데, 그 길은 가짜 AI 대본에 없다. 그래서 이 묶음 동안만
   *   X·Y의 싫어하는 재료를 비우고(판정 건너뜀) 끝에 되돌린다.
   * - 다시 동의는 사진 판독(사진이 든 문구 버전만 받음)으로 본다. 끝에 X를 옛 버전 동의로 되돌린다.
   */
  async function newMenuAndReconsent(state: { xId: string; yId: string }) {
    const { xId, yId } = state;
    const label = "C-34";
    const lastUsageId = Number(
      (await sql<{ n: string | null }>(`select max(id) n from ai_usage`))[0]
        ?.n ?? 0,
    );
    const recipeNames = async (userId: string) =>
      (
        await sql<{ name: string }>(
          `select name from recipes where user_id = $1`,
          [userId],
        )
      ).map((row) => row.name);
    const [xNames, yNames] = [await recipeNames(xId), await recipeNames(yId)];
    check(
      label,
      "준비: X에게만 QA엑스레시피, Y에게만 QA와이레시피가 있다",
      xNames.includes("QA엑스레시피") &&
        !xNames.includes("QA와이레시피") &&
        yNames.includes("QA와이레시피") &&
        !yNames.includes("QA엑스레시피"),
      { xNames, yNames },
    );
    const dislikedOf = async (who: User) =>
      String(
        (
          (await get(who, "/api/settings")).json as {
            view?: { dislikedIngredients?: string };
          }
        ).view?.dislikedIngredients,
      );
    const xDisliked = await dislikedOf(X);
    const yDisliked = await dislikedOf(Y);
    const prep = [
      await call(X, "PUT", `/api/admin/users/${yId}/features`, {
        aiEnabled: true,
      }),
      await call(X, "PUT", "/api/settings/disliked-ingredients", { text: "" }),
      await call(Y, "PUT", "/api/settings/disliked-ingredients", { text: "" }),
    ];
    check(
      label,
      "준비: Y AI 켜기, X·Y 싫어하는 재료 비우기 (판정 AI를 부르지 않게)",
      prep.every(okOf),
      prep,
    );

    // ── B3-69 7번: X의 레시피 풀이 Y의 추천에 쓰이지 않는다 (반대도) ──
    const text = "QA 새 메뉴 추천해 줘";
    const menu = (name: string, reason: string) => ({
      name,
      meal: "lunch_dinner",
      reason,
      ingredients: ["닭가슴살", "현미밥"],
    });
    addScriptEntry(text, [
      [
        {
          name: "propose_new_menus",
          input: {
            menus: [
              menu(
                "QA엑스레시피",
                "닭을 다른 조리법으로 먹어 보는 메뉴입니다.",
              ),
              menu("QA와이레시피", "닭을 덮밥으로 먹어 보는 메뉴입니다."),
              menu("두부 버섯 덮밥", "두부를 덮밥으로 먹어 보는 메뉴입니다."),
            ],
          },
        },
      ],
    ]);
    const recommend = (who: User) =>
      call(
        who,
        "POST",
        "/api/assistant/proposals",
        {
          text,
          viewedWeek: W,
          selectedDay: null,
          features: [CONVERSATION_FEATURE],
        },
        { "Idempotency-Key": `c-34-${who.label}-menu-0001` },
      );
    const questionOf = (r: Res) =>
      (r.json as { clarification?: { question?: string } }).clarification
        ?.question ?? "";
    const yMenu = await recommend(Y);
    const yQuestion = questionOf(yMenu);
    check(
      label,
      "B3-69 7번: Y의 추천에는 X의 레시피 이름(QA엑스레시피)이 빠지지 않고, Y 자기 레시피(QA와이레시피)는 빠진다",
      yMenu.status === 200 &&
        yQuestion.includes("1. QA엑스레시피 (점심·저녁)") &&
        yQuestion.includes("2. 두부 버섯 덮밥 (점심·저녁)") &&
        !yQuestion.includes("QA와이레시피"),
      yMenu,
    );
    const xMenu = await recommend(X);
    const xQuestion = questionOf(xMenu);
    check(
      label,
      "B3-69 7번 반대: X의 추천에는 Y의 레시피 이름(QA와이레시피)이 빠지지 않고, X 자기 레시피(QA엑스레시피)는 빠진다",
      xMenu.status === 200 &&
        xQuestion.includes("1. QA와이레시피 (점심·저녁)") &&
        xQuestion.includes("2. 두부 버섯 덮밥 (점심·저녁)") &&
        !xQuestion.includes("QA엑스레시피"),
      xMenu,
    );
    const menuUsage = await sql<{ user_id: string; kind: string }>(
      `select user_id, kind from ai_usage where id > $1 order by id`,
      [lastUsageId],
    );
    check(
      label,
      "B3-69 7번: 추천 AI 사용량은 부른 사람 몫에 한 줄씩 (Y 1, X 1)",
      JSON.stringify(menuUsage) ===
        JSON.stringify([
          { user_id: yId, kind: "assistant" },
          { user_id: xId, kind: "assistant" },
        ]),
      menuUsage,
    );

    // ── B3-71 6번: X의 다시 동의·거두기가 Y의 동의 상태를 바꾸지 않는다 (반대도) ──
    const oldVersion = AI_CONSENT_VERSION;
    const newVersion = AI_PHOTO_CONSENT_VERSIONS[0];
    const script = JSON.parse(readFileSync(aiScriptPath, "utf8")) as {
      photoReads?: unknown[];
    };
    script.photoReads = [
      {
        output: {
          isNutritionLabel: true,
          kcal: 120,
          carbG: 3,
          proteinG: 24,
          fatG: 1.5,
          basisText: "100 g당",
          basisWeightAmount: 100,
          basisWeightUnit: "g",
          basisCountAmount: null,
          basisCountUnit: null,
        },
      },
    ];
    writeFileSync(aiScriptPath, JSON.stringify(script, null, 2));
    const readPhoto = (who: User) =>
      call(who, "POST", "/api/ingredients/nutrition-photo", {
        unit: "g",
        photo: { mediaType: "image/jpeg", base64: TINY_JPEG },
      });
    const consentOf = async (who: User) =>
      (
        (await get(who, "/api/me")).json as {
          me?: { aiConsent?: unknown };
        }
      ).me?.aiConsent;
    const onlyOld = {
      required: false,
      version: oldVersion,
      agreedVersion: oldVersion,
    };
    const photoUsageOf = async (userId: string) =>
      Number(
        (
          await sql<{ n: string }>(
            `select count(*) n from ai_usage where user_id = $1 and kind = 'photo_read' and id > $2`,
            [userId, lastUsageId],
          )
        )[0]?.n,
      );

    const yBefore = await readPhoto(Y);
    const xBefore = await readPhoto(X);
    check(
      label,
      "B3-71 6번 준비: X·Y 둘 다 옛 버전만 → 사진 판독 403 ai_reconsent_required",
      newVersion !== undefined &&
        newVersion !== oldVersion &&
        yBefore.status === 403 &&
        reasonOf(yBefore) === "ai_reconsent_required" &&
        xBefore.status === 403 &&
        reasonOf(xBefore) === "ai_reconsent_required",
      { newVersion, oldVersion, yBefore, xBefore },
    );
    const xAgree = await call(X, "POST", "/api/me/ai-consent", {
      version: newVersion,
    });
    const xPhoto = await readPhoto(X);
    const yConsentAfterXAgree = await consentOf(Y);
    const yPhotoAfterXAgree = await readPhoto(Y);
    check(
      label,
      "B3-71 6번: X가 새 버전에 동의 → X 사진 판독 200, Y는 그대로 옛 버전만·사진 403 ai_reconsent_required",
      xAgree.status === 200 &&
        xPhoto.status === 200 &&
        okOf(xPhoto) &&
        JSON.stringify(yConsentAfterXAgree) === JSON.stringify(onlyOld) &&
        yPhotoAfterXAgree.status === 403 &&
        reasonOf(yPhotoAfterXAgree) === "ai_reconsent_required",
      { xAgree, xPhoto, yConsentAfterXAgree, yPhotoAfterXAgree },
    );
    const xWithdraw = await call(X, "DELETE", "/api/me/ai-consent");
    const yConsentAfterXWithdraw = await consentOf(Y);
    const yPhotoAfterXWithdraw = await readPhoto(Y);
    check(
      label,
      "B3-71 6번: X가 동의를 거둠 → Y의 동의는 그대로 옛 버전, Y 사진 403, Y의 사진 판독 사용량 0줄",
      xWithdraw.status === 200 &&
        JSON.stringify(yConsentAfterXWithdraw) === JSON.stringify(onlyOld) &&
        yPhotoAfterXWithdraw.status === 403 &&
        reasonOf(yPhotoAfterXWithdraw) === "ai_reconsent_required" &&
        (await photoUsageOf(yId)) === 0,
      { xWithdraw, yConsentAfterXWithdraw, yPhotoAfterXWithdraw },
    );
    const yAgree = await call(Y, "POST", "/api/me/ai-consent", {
      version: newVersion,
    });
    const yPhoto = await readPhoto(Y);
    const xConsentAfterYAgree = await consentOf(X);
    const xPhotoAfterYAgree = await readPhoto(X);
    check(
      label,
      "B3-71 6번 반대: Y가 새 버전에 동의 → Y 사진 200, 거둔 X는 그대로 동의 없음·사진 403 ai_consent_required",
      yAgree.status === 200 &&
        yPhoto.status === 200 &&
        okOf(yPhoto) &&
        JSON.stringify(xConsentAfterYAgree) ===
          JSON.stringify({
            required: true,
            version: oldVersion,
            agreedVersion: null,
          }) &&
        xPhotoAfterYAgree.status === 403 &&
        reasonOf(xPhotoAfterYAgree) === "ai_consent_required",
      { yAgree, yPhoto, xConsentAfterYAgree, xPhotoAfterYAgree },
    );
    const photoUsage = [await photoUsageOf(xId), await photoUsageOf(yId)];
    check(
      label,
      "B3-71 6번: 사진 판독 사용량은 판독한 사람 몫에 한 줄씩 (X 1, Y 1)",
      JSON.stringify(photoUsage) === JSON.stringify([1, 1]),
      photoUsage,
    );

    // 되돌리기 + 이 묶음에서 실제 AI·판정 AI를 부르지 않았다
    const restore = [
      await call(X, "POST", "/api/me/ai-consent", { version: oldVersion }),
      await call(X, "PUT", "/api/settings/disliked-ingredients", {
        text: xDisliked,
      }),
      await call(Y, "PUT", "/api/settings/disliked-ingredients", {
        text: yDisliked,
      }),
      await call(X, "PUT", `/api/admin/users/${yId}/features`, {
        aiEnabled: false,
      }),
    ];
    const restored = [
      await consentOf(X),
      await dislikedOf(X),
      await dislikedOf(Y),
    ];
    check(
      label,
      "되돌리기: X 옛 버전 동의, X·Y 싫어하는 재료 원래대로, Y AI 끄기",
      restore[0]?.status === 200 &&
        restore.slice(1).every(okOf) &&
        JSON.stringify(restored) ===
          JSON.stringify([onlyOld, xDisliked, yDisliked]) &&
        xDisliked.includes("QA엑스싫어함") &&
        yDisliked.includes("QA와이싫어함"),
      { restore, restored },
    );
    const blockUsage = await sql<{ model: string; kind: string }>(
      `select model, kind from ai_usage where id > $1`,
      [lastUsageId],
    );
    check(
      label,
      "이 묶음의 AI 사용량은 모두 가짜 AI(e2e-fake)이고 싫어하는 재료 판정이 없다",
      blockUsage.length === 4 &&
        blockUsage.every(
          (row) => row.model === "e2e-fake" && row.kind !== "disliked_check",
        ),
      blockUsage,
    );
  }

  // ── 8번: Y 계정 삭제 전후 X 줄 수 ──
  async function deletion(state: { xId: string; yId: string }) {
    const xBefore = await countRowsOf(state.xId);
    const del = await call(
      Y,
      "POST",
      "/api/auth/delete-user",
      { password: Y_PASSWORD },
      {},
      null,
    );
    check("8", "Y 계정 삭제 200", del.status === 200, del);
    const xAfter = await countRowsOf(state.xId);
    const yAfter = await countRowsOf(state.yId);
    check(
      "8",
      "X의 표별 줄 수가 삭제 전과 같다",
      JSON.stringify(xBefore) === JSON.stringify(xAfter),
      { xBefore, xAfter },
    );
    check(
      "8",
      `Y 계정 삭제 앞뒤로 X의 말로 시키기 기록 줄 수가 같다 (${xBefore.assistant_logs} → ${xAfter.assistant_logs}줄)`,
      xBefore.assistant_logs >= 1 &&
        xBefore.assistant_logs === xAfter.assistant_logs,
      { before: xBefore.assistant_logs, after: xAfter.assistant_logs },
    );
    check(
      "8",
      "Y의 줄은 모두 지워졌다",
      Object.values(yAfter).every((n) => n === 0),
      yAfter,
    );
    const ySession = await get(Y, `/api/weeks/${W}/shopping-list`);
    check("8", "삭제 뒤 Y의 앱 세션은 401", ySession.status === 401, ySession);
  }

  try {
    const state = await setup();
    await newMenuAndReconsent(state);
    await deletion(state);
  } catch (error) {
    check(
      "실행",
      "검사가 끝까지 돌았다",
      false,
      String((error as Error).stack ?? error),
    );
  }

  // 새 주소를 빠뜨리지 않는다: 표에서 "call"인 주소를 모두 불렀는지
  const missed = Object.entries(ENDPOINTS)
    .filter(([key, plan]) => plan === "call" && !called.has(key))
    .map(([key]) => key);
  check(
    "주소",
    `주소 표(endpoints.ts)의 "call" 주소를 모두 불렀다 (${called.size}개)`,
    missed.length === 0,
    missed,
  );
  return checks;
}
