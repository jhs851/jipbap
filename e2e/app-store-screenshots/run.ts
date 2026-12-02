/**
 * App Store 스크린샷 8장 (docs/design-v3/14-app-store.md 44.4): 장면 4장 × 중간·큰 화면 시뮬레이터 두 대.
 *
 *   node e2e/app-store-screenshots/run.ts          (Node 26. 테스트 잠금을 스스로 잡는다)
 *
 * 왜 mobile/scripts/maestro.sh가 아닌가: maestro.sh는 기기 하나, 흐름마다 시작 상태를 새로 만든다. 44.4.1은
 * "같은 서버·같은 계정·같은 주 데이터로 두 기기를 다 찍는다"이고 일요일 초안은 서버가 난수 시드로 만든다. 그래서 서버·DB를
 * 한 번 띄운 채 두 기기에서 흐름(mobile/scripts/captures/app-store-*.yaml)을 번갈아 돌린다. 앱 번들을 만드는 법은 maestro.sh와 같다.
 *
 * 하는 일
 *   1. 테스트 잠금(scripts/test-lock.ts) → 서버 빌드(SKIP_BUILD=1이면 건너뜀) → JS 번들을 끼운 시뮬레이터 앱
 *   2. E2E DB(54329)와 서버(3100). 오늘 2026-12-06(일). 이 실행만의 CRON_SECRET. ANTHROPIC_API_KEY는 빈 값으로 준다
 *      (next start가 .env.local의 키를 읽지 않게. AI 서비스를 부르지 않는다, 44.4.1)
 *   3. 시작 상태 e2e/app-prepare/app-store.ts (시험 사용자 신청) → 중간 기기가 승인 대기를 본 뒤 승인·AI 켜기 → 온보딩 건너뛰기·AI 동의
 *   4. 일요일 초안 예약 작업 주소 → 기준 벗어난 날이 3일 이상이면 새로 짜기(최대 3번)
 *   5. 1번을 두 기기에서 찍고 → 중간 기기에서 확정 → 고른 날·장보기 체크 → 2·3·4번을 두 기기에서
 *   6. PNG 크기·알파 확인. 끝나면(실패 포함) 서버·DB를 끄고 상태 막대를 되돌린다
 *
 * 환경 변수: MEDIUM_DEVICE(기본 "iPhone 17 Pro"), LARGE_DEVICE(기본 "iPhone 17 Pro Max"), JIPBAP_SIM_APP(maestro.sh와 같음), SKIP_BUILD=1
 * 값은 모두 개발 전용이고 E2E용 로컬 DB에만 생긴다. 운영 서버·운영 계정은 쓰지 않는다.
 */
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { connect } from "node:net";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync, inflateSync } from "node:zlib";
import { LOCAL_E2E_HOST, LOCAL_E2E_PORT } from "../../db/e2e/local-target.ts";
import {
  E2E_SERVER_BASE_URL,
  E2E_SERVER_PORT,
  readE2eServerEnv,
} from "../../db/e2e/server-env.ts";
import type {
  ShoppingListResponse,
  WeekPlanResponse,
} from "../../domain/api-responses.ts";
import {
  adminCookie,
  approve,
  CAPTURE_PASSWORD,
  enableAi,
} from "../app-prepare/account-api.ts";

const THIS_FILE = fileURLToPath(import.meta.url);
const ROOT = join(dirname(THIS_FILE), "../..");
const MOBILE = join(ROOT, "mobile");
const CAPTURES = join(MOBILE, "scripts", "captures");
const SHOTS = join(ROOT, "docs", "app-store", "screenshots");
const WORK = join(tmpdir(), "jipbap-app-store");

const TODAY = "2026-12-06";
const NEXT_WEEK = "2026-12-07";
const EMAIL = "screenshot@example.com";
const MAX_REGENERATE = 3;

type Device = {
  folder: "medium" | "large";
  name: string;
  /** Apple이 받는 크기 (44.1 표). 첫째가 44.4.1의 기본 기기 */
  sizes: readonly (readonly [number, number])[];
  udid: string;
};

const DEVICE_SPECS = [
  {
    folder: "medium",
    name: process.env.MEDIUM_DEVICE ?? "iPhone 17 Pro",
    sizes: [
      [1206, 2622],
      [1179, 2556],
    ],
  },
  {
    folder: "large",
    name: process.env.LARGE_DEVICE ?? "iPhone 17 Pro Max",
    sizes: [
      [1320, 2868],
      [1290, 2796],
    ],
  },
] as const;

if (process.env.JIPBAP_TEST_LOCK_PID === undefined) {
  const locked = spawnSync(
    process.execPath,
    [join(ROOT, "scripts", "test-lock.ts"), process.execPath, THIS_FILE],
    { stdio: "inherit" },
  );
  process.exit(locked.status ?? 1);
}

function run(command: string, args: string[], options: { cwd?: string } = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? ROOT,
    encoding: "utf8",
    env: process.env,
  });
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(" ")} 실패\n${result.stdout}\n${result.stderr}`,
    );
  }
  return result.stdout;
}

function portOpen(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host, port });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
}

async function waitFor(check: () => Promise<boolean>, what: string) {
  for (let i = 0; i < 90; i += 1) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`${what}이(가) 뜨지 않았다`);
}

/** 가장 새 iOS 런타임에서 이름이 같은 기기 (maestro.sh와 같은 규칙) */
function findUdid(name: string): string {
  const { devices } = JSON.parse(
    run("xcrun", ["simctl", "list", "devices", "available", "-j"]),
  ) as { devices: Record<string, { name: string; udid: string }[]> };
  const version = (key: string) =>
    (key.match(/iOS-(\d+)-(\d+)/) ?? []).slice(1).map(Number);
  const runtimes = Object.keys(devices)
    .filter((key) => key.includes("iOS"))
    .sort((a, b) => {
      const [x, y] = [version(a), version(b)];
      return (y[0] ?? 0) - (x[0] ?? 0) || (y[1] ?? 0) - (x[1] ?? 0);
    });
  for (const key of runtimes) {
    const found = devices[key]?.find((device) => device.name === name);
    if (found !== undefined) return found.udid;
  }
  throw new Error(
    `시뮬레이터가 없다: ${name} (44.4.1의 대체 기기를 MEDIUM_DEVICE·LARGE_DEVICE로)`,
  );
}

function simApp(): string {
  const given = process.env.JIPBAP_SIM_APP;
  if (given !== undefined) return given;
  const base = join(homedir(), "jipbap-sim-app");
  const latest = readdirSync(base)
    .filter((dir) => existsSync(join(base, dir, "app.app")))
    .sort()
    .at(-1);
  if (latest === undefined)
    throw new Error("~/jipbap-sim-app/<날짜>/app.app이 없다");
  return join(base, latest, "app.app");
}

/** 지금 JS 번들을 끼운 시뮬레이터 앱 (maestro.sh build_app의 plain과 같다) */
function buildApp(): string {
  const embed = join(WORK, "embed");
  const dest = join(WORK, "app.app");
  rmSync(embed, { recursive: true, force: true });
  mkdirSync(embed, { recursive: true });
  const eas = JSON.parse(readFileSync(join(MOBILE, "eas.json"), "utf8")) as {
    build: { simulator: { env: Record<string, string> } };
  };
  const simEnv = eas.build.simulator.env;
  const bundled = spawnSync(
    "npx",
    [
      "expo",
      "export:embed",
      "--platform",
      "ios",
      "--dev",
      "false",
      "--entry-file",
      "node_modules/expo-router/entry.js",
      "--bundle-output",
      join(embed, "main.jsbundle"),
      "--assets-dest",
      embed,
    ],
    {
      cwd: MOBILE,
      encoding: "utf8",
      env: {
        ...process.env,
        EXPO_PUBLIC_API_BASE_URL: E2E_SERVER_BASE_URL,
        EXPO_PUBLIC_E2E_UNLOCK_KEY: "",
        EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID:
          simEnv.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? "",
        EXPO_PUBLIC_PRIVACY_URL: simEnv.EXPO_PUBLIC_PRIVACY_URL ?? "",
        EXPO_PUBLIC_CONTACT_EMAIL: simEnv.EXPO_PUBLIC_CONTACT_EMAIL ?? "",
      },
    },
  );
  if (bundled.status !== 0) throw new Error(`JS 번들 실패\n${bundled.stderr}`);
  const pnpmDir = join(ROOT, "node_modules", ".pnpm");
  const hermesDir = readdirSync(pnpmDir).find((dir) =>
    dir.startsWith("hermes-compiler@"),
  );
  if (hermesDir === undefined) throw new Error("hermes-compiler가 없다");
  run(
    join(
      pnpmDir,
      hermesDir,
      "node_modules/hermes-compiler/hermesc/osx-bin/hermesc",
    ),
    [
      "-emit-binary",
      "-O",
      "-out",
      join(embed, "main.hbc"),
      join(embed, "main.jsbundle"),
    ],
  );
  rmSync(dest, { recursive: true, force: true });
  cpSync(simApp(), dest, { recursive: true });
  cpSync(join(embed, "main.hbc"), join(dest, "main.jsbundle"));
  cpSync(join(embed, "assets"), join(dest, "assets"), { recursive: true });
  run("codesign", ["--force", "--deep", "--sign", "-", dest]);
  return dest;
}

function maestro(
  device: Device,
  flow: string,
  env: Record<string, string> = {},
) {
  const args = ["--device", device.udid, "test"];
  for (const [name, value] of Object.entries(env))
    args.push("-e", `${name}=${value}`);
  args.push(
    join(CAPTURES, `${flow}.yaml`),
    "--test-output-dir",
    join(WORK, "maestro"),
  );
  console.log(`▶ ${device.folder} ${flow}`);
  const result = spawnSync(
    join(homedir(), ".maestro", "bin", "maestro"),
    args,
    {
      cwd: join(MOBILE, ".maestro"),
      encoding: "utf8",
    },
  );
  if (result.status !== 0) {
    throw new Error(
      `흐름 실패: ${flow} (${device.name})\n${result.stdout.slice(-3000)}`,
    );
  }
}

/** PNG 덩어리 하나 (길이 · 종류 · 내용 · CRC) */
function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])));
  return Buffer.concat([head, data, crc]);
}

/**
 * simctl 캡처(8비트 RGBA PNG)에서 알파 채널을 뺀 RGB PNG로 다시 쓴다 (Apple은 알파 있는 이미지를 받지 않는다, 44.1).
 * 색 값은 그대로 두는 무손실 변환이다. 투명한 픽셀이 하나라도 있으면 빼면 모양이 바뀌므로 멈춘다.
 */
function stripAlpha(path: string) {
  const file = readFileSync(path);
  let offset = 8;
  let ihdr: Buffer | undefined;
  const idat: Buffer[] = [];
  while (offset < file.length) {
    const length = file.readUInt32BE(offset);
    const type = file.toString("ascii", offset + 4, offset + 8);
    const data = file.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") ihdr = Buffer.from(data);
    if (type === "IDAT") idat.push(data);
    offset += 12 + length;
  }
  if (ihdr === undefined) throw new Error(`PNG 머리가 없다: ${path}`);
  const width = ihdr.readUInt32BE(0);
  const height = ihdr.readUInt32BE(4);
  if (ihdr[8] !== 8 || ihdr[9] !== 6 || ihdr[12] !== 0) {
    throw new Error(`8비트 RGBA(비월 없음) PNG가 아니다: ${path}`);
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const rgba = Buffer.alloc(stride * height);
  const paeth = (a: number, b: number, c: number) => {
    const p = a + b - c;
    const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x += 1) {
      const a = x >= 4 ? (rgba[y * stride + x - 4] ?? 0) : 0;
      const b = y > 0 ? (rgba[(y - 1) * stride + x] ?? 0) : 0;
      const c = x >= 4 && y > 0 ? (rgba[(y - 1) * stride + x - 4] ?? 0) : 0;
      const value = line[x] ?? 0;
      const predicted =
        filter === 0
          ? 0
          : filter === 1
            ? a
            : filter === 2
              ? b
              : filter === 3
                ? (a + b) >> 1
                : paeth(a, b, c);
      rgba[y * stride + x] = (value + predicted) & 0xff;
    }
  }
  const rgb = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    rgb[y * (width * 3 + 1)] = 0;
    for (let x = 0; x < width; x += 1) {
      const from = y * stride + x * 4;
      if (rgba[from + 3] !== 255)
        throw new Error(`투명한 픽셀이 있다: ${path} (${x}, ${y})`);
      rgba.copy(rgb, y * (width * 3 + 1) + 1 + x * 3, from, from + 3);
    }
  }
  const header = Buffer.from(ihdr);
  header[9] = 2;
  writeFileSync(
    path,
    Buffer.concat([
      file.subarray(0, 8),
      pngChunk("IHDR", header),
      pngChunk("IDAT", deflateSync(rgb, { level: 9 })),
      pngChunk("IEND", Buffer.alloc(0)),
    ]),
  );
}

function shoot(device: Device, file: string) {
  const path = join(SHOTS, device.folder, file);
  run("xcrun", ["simctl", "io", device.udid, "screenshot", "--type=png", path]);
  stripAlpha(path);
  const info = run("sips", [
    "-g",
    "pixelWidth",
    "-g",
    "pixelHeight",
    "-g",
    "hasAlpha",
    path,
  ]);
  const width = Number(info.match(/pixelWidth: (\d+)/)?.[1]);
  const height = Number(info.match(/pixelHeight: (\d+)/)?.[1]);
  const alpha = info.match(/hasAlpha: (\w+)/)?.[1];
  const sizeOk = device.sizes.some(([w, h]) => w === width && h === height);
  console.log(`  ${path}: ${width} × ${height}, 알파 ${alpha}`);
  if (!sizeOk) throw new Error(`크기가 Apple이 받는 크기가 아니다: ${path}`);
  if (alpha !== "no") throw new Error(`알파 채널이 있다: ${path}`);
}

async function api<T>(
  cookie: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const response = await fetch(`${E2E_SERVER_BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "expo-origin": "jipbap://",
      Cookie: cookie,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await response.json()) as T & { ok?: boolean };
  if (!response.ok || json.ok !== true) {
    throw new Error(
      `${method} ${path}: ${response.status} ${JSON.stringify(json)}`,
    );
  }
  return json;
}

async function userCookie(): Promise<string> {
  const response = await fetch(
    `${E2E_SERVER_BASE_URL}/api/auth/sign-in/email`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "expo-origin": "jipbap://",
      },
      body: JSON.stringify({ email: EMAIL, password: CAPTURE_PASSWORD }),
    },
  );
  if (!response.ok)
    throw new Error(`시험 계정 로그인 실패: ${response.status}`);
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}

async function nextWeekPlan(cookie: string) {
  const { view } = await api<Extract<WeekPlanResponse, { ok: true }>>(
    cookie,
    "GET",
    `/api/weeks/${NEXT_WEEK}/plan`,
  );
  if (view.plan === null) throw new Error("다음 주 식단이 없다");
  return view.plan;
}

// 흐름 하나가 도는 동안(수십 초) 쉬던 연결을 서버가 먼저 닫아, 그 연결을 다시 쓴 요청이 ECONNRESET으로 끝난다.
// 연결 오류(응답 없음)일 때만 한 번 더 보낸다. account-api.ts의 요청도 같은 fetch를 쓴다
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  try {
    return await originalFetch(input, init);
  } catch {
    return originalFetch(input, init);
  }
};

const children: ChildProcess[] = [];
let devices: Device[] = [];

function cleanup() {
  for (const child of children) child.kill("SIGTERM");
  for (const device of devices) {
    spawnSync("xcrun", ["simctl", "status_bar", device.udid, "clear"]);
  }
}
process.once("exit", cleanup);
process.once("SIGINT", () => process.exit(130));
process.once("SIGTERM", () => process.exit(143));

async function main() {
  for (const [host, port] of [
    [LOCAL_E2E_HOST, LOCAL_E2E_PORT],
    ["127.0.0.1", E2E_SERVER_PORT],
  ] as const) {
    if (await portOpen(host, port)) {
      throw new Error(
        `포트 ${port}에 무엇이 이미 떠 있다. 잠금 밖에서 띄운 서버·DB를 끄고 다시 돌린다`,
      );
    }
  }
  devices = DEVICE_SPECS.map((spec) => ({
    ...spec,
    udid: findUdid(spec.name),
  }));
  mkdirSync(WORK, { recursive: true });
  for (const device of devices)
    mkdirSync(join(SHOTS, device.folder), { recursive: true });

  if (process.env.SKIP_BUILD === undefined) {
    console.log("서버 빌드 중…");
    run("pnpm", ["build"]);
  }
  console.log("앱 번들 만드는 중…");
  const app = buildApp();

  children.push(
    spawn(process.execPath, ["db/e2e/serve.ts"], {
      cwd: ROOT,
      stdio: "ignore",
    }),
  );
  await waitFor(() => portOpen(LOCAL_E2E_HOST, LOCAL_E2E_PORT), "E2E DB");
  const cronSecret = randomBytes(24).toString("hex");
  children.push(
    spawn(
      join(ROOT, "node_modules", ".bin", "next"),
      ["start", "-p", String(E2E_SERVER_PORT), "-H", "127.0.0.1"],
      {
        cwd: ROOT,
        stdio: ["ignore", "ignore", "inherit"],
        env: {
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          NODE_ENV: "production",
          ...readE2eServerEnv(),
          E2E_TODAY: TODAY,
          CRON_SECRET: cronSecret,
          // 빈 값이면 next start가 .env.local의 키로 채우지 않는다(이미 있는 이름은 덮지 않음). AI 서비스를 부르지 않는다
          ANTHROPIC_API_KEY: "",
        },
      },
    ),
  );
  await waitFor(
    async () =>
      (await fetch(`${E2E_SERVER_BASE_URL}/api/today`).catch(() => null)) !==
      null,
    "서버",
  );

  for (const device of devices) {
    spawnSync("xcrun", ["simctl", "boot", device.udid]);
    run("xcrun", ["simctl", "bootstatus", device.udid, "-b"]);
    run("xcrun", ["simctl", "ui", device.udid, "appearance", "light"]);
    run("xcrun", ["simctl", "ui", device.udid, "content_size", "large"]);
    run("xcrun", [
      "simctl",
      "status_bar",
      device.udid,
      "override",
      "--time",
      "9:41",
      "--batteryState",
      "discharging",
      "--batteryLevel",
      "100",
      "--wifiMode",
      "active",
      "--wifiBars",
      "3",
      "--cellularMode",
      "active",
      "--cellularBars",
      "4",
    ]);
    spawnSync("xcrun", [
      "simctl",
      "uninstall",
      device.udid,
      "com.jhs851.jipbap",
    ]);
    run("xcrun", ["simctl", "install", device.udid, app]);
  }
  const [medium, large] = devices as [Device, Device];

  run(process.execPath, ["e2e/app-prepare/app-store.ts"]);
  maestro(medium, "app-store-wait");
  const admin = await adminCookie();
  await enableAi(admin, await approve(admin, EMAIL));
  maestro(medium, "app-store-start");

  const cron = await fetch(`${E2E_SERVER_BASE_URL}/api/cron/sunday-draft`, {
    headers: { authorization: `Bearer ${cronSecret}` },
  });
  console.log(`일요일 초안: ${cron.status} ${await cron.text()}`);
  if (!cron.ok) throw new Error("일요일 초안 예약 작업 실패");
  const cookie = await userCookie();
  let missed = (await nextWeekPlan(cookie)).days.filter(
    (day) => day.verdict.status === "missed",
  ).length;
  let regenerated = 0;
  console.log(`초안의 기준 벗어난 날: ${missed}일`);
  while (missed >= 3 && regenerated < MAX_REGENERATE) {
    await api(cookie, "POST", `/api/weeks/${NEXT_WEEK}/plan/regenerate`, {});
    regenerated += 1;
    missed = (await nextWeekPlan(cookie)).days.filter(
      (day) => day.verdict.status === "missed",
    ).length;
    console.log(`새로 짜기 ${regenerated}번 → 기준 벗어난 날 ${missed}일`);
  }

  maestro(large, "app-store-sign-in");
  for (const device of devices) {
    maestro(device, "app-store-01");
    shoot(device, "01-plan-draft.png");
  }

  maestro(medium, "app-store-confirm");
  const plan = await nextWeekPlan(cookie);
  const day = plan.days.find(
    (candidate) =>
      (candidate.weekday === "tue" || candidate.weekday === "wed") &&
      candidate.verdict.status === "met" &&
      candidate.meals.every((meal) => meal.kind === "recipe"),
  );
  if (day === undefined)
    throw new Error("화·수 중 기준 충족이고 세 끼가 모두 레시피인 날이 없다");
  const date = Number(day.date.slice(8));
  const weekdayName = day.weekday === "tue" ? "화" : "수";
  const dayLabel = `${weekdayName} ${date}, 12월 ${date}일 ${weekdayName}요일, 기준 충족`;
  console.log(`2번에서 고른 날: ${day.date} (${dayLabel})`);

  const { view } = await api<Extract<ShoppingListResponse, { ok: true }>>(
    cookie,
    "GET",
    `/api/weeks/${NEXT_WEEK}/shopping-list`,
  );
  if (view.list === null) throw new Error("다음 주 장보기 목록이 없다");
  const items = view.list.categories.flatMap((category) => category.items);
  const stock = items.filter((item) => item.kind === "stock_check").slice(0, 2);
  for (const item of stock) {
    await api(
      cookie,
      "PUT",
      `/api/weeks/${NEXT_WEEK}/shopping-checks/${item.ingredientId}`,
      {
        haveAtHome: true,
      },
    );
  }
  const firstProtein = view.list.categories.find(
    (category) => category.category === "protein",
  )?.items[0];
  if (firstProtein === undefined) throw new Error("단백질 묶음이 비었다");
  console.log(
    `집에 있음: ${stock.map((item) => item.name).join(", ")} / 펼친 품목: ${firstProtein.name}`,
  );

  for (const device of devices) {
    maestro(device, "app-store-02", { DAY: dayLabel });
    shoot(device, "02-plan-day.png");
    maestro(device, "app-store-03", { ITEM: firstProtein.name });
    shoot(device, "03-shopping.png");
    maestro(device, "app-store-04");
    shoot(device, "04-recipes.png");
  }
  console.log(
    `\n끝. 새로 짜기 ${regenerated}번(기준 벗어난 날 ${missed}일), 고른 날 ${day.date}, 기기 ${devices.map((d) => d.name).join(" · ")}`,
  );
}

// 띄운 서버·DB가 살아 있어 저절로 끝나지 않으므로 직접 끝낸다 (exit에서 cleanup)
main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
