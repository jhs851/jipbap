/**
 * 운영용 DB에 접속하기 (db:prod:setup·db:prod:backup·db:prod:restore가 함께 쓴다). 비밀 값을 어디에도 남기지 않는 방식이다.
 *
 * - 운영용 주소는 파일이나 환경 변수에서 읽지 않는다. 터미널에서 화면에 보이지 않게 붙여 넣는다.
 * - Supabase 세션 모드 풀러 주소만 받고, .env.local의 개발용 프로젝트와 같으면 접속하지 않는다.
 * - 대상 프로젝트 ref를 보여 주고 `prod`를 직접 쳐야 진행한다. 사람이 치는 터미널에서만 돈다. Vercel에서는 돌지 않는다.
 * - 서버 인증서를 검증한다 (db/tls.ts).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Pool } from "pg";
import { isRunningOnVercel } from "../e2e/local-target.ts";
import { readTlsOptions } from "../tls.ts";
import {
  describeRejection,
  isPasswordPlaceholder,
  readDevelopmentProjectRefs,
  readProductionTarget,
} from "./target.ts";
import { askHidden, askVisible, assertInteractive } from "./terminal-input.ts";

export const CONFIRM_WORD = "prod";
const CONNECT_TIMEOUT_MS = 10_000;

function readEnvLocal(): string | null {
  try {
    return readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
  } catch {
    return null;
  }
}

function passwordInUrl(url: string): string {
  return URL.canParse(url) ? decodeURIComponent(new URL(url).password) : "";
}

/** 사람이 치는 터미널인지부터 본다 (무엇이든 출력하거나 읽기 전에). Vercel이면 멈춘다. */
export function assertHumanTerminal(): void {
  if (isRunningOnVercel(process.env)) {
    throw new Error("Vercel에서는 실행하지 않습니다.");
  }
  assertInteractive();
}

/**
 * 운영용 주소를 받고, 대상 프로젝트를 확인받은 뒤 연결 풀을 돌려준다. intro는 처음에 보일 한 줄(무엇을 하는지)이다.
 * 확인 답이 `prod`가 아니면 접속하지 않고 오류를 던진다.
 */
export async function connectProduction(
  intro: string,
): Promise<{ pool: Pool; projectRef: string }> {
  assertHumanTerminal();
  // 인증서가 없으면 주소를 묻기 전에 멈춘다.
  const tls = readTlsOptions();

  const developmentRefs = readDevelopmentProjectRefs(readEnvLocal());
  console.log(intro);
  console.log(
    developmentRefs.length === 0
      ? "[주의] .env.local에서 개발용 프로젝트 주소를 찾지 못해, 개발용과 같은 프로젝트인지 비교하지 못합니다."
      : `개발용 프로젝트(.env.local): ${developmentRefs.join(", ")}  ← 이것과 같은 프로젝트면 멈춥니다.`,
  );
  console.log("");

  const url = await askHidden(
    "운영용 프로젝트 Connect 창의 Session pooler 주소를 붙여 넣고 Enter (화면에 보이지 않습니다): ",
  );
  const password = isPasswordPlaceholder(passwordInUrl(url))
    ? await askHidden(
        "주소에 비밀번호 자리 표시가 있습니다. 운영용 DB 비밀번호를 붙여 넣고 Enter (화면에 보이지 않습니다): ",
      )
    : null;

  const result = readProductionTarget(url, password, developmentRefs);
  if (!result.ok) {
    throw new Error(describeRejection(result.reason));
  }
  const { target } = result;

  console.log("");
  console.log(`대상 프로젝트: ${target.projectRef}`);
  console.log(`대상 호스트:   ${target.host}:${target.port} (Session pooler)`);
  console.log(
    "Supabase 대시보드에서 운영용 프로젝트를 열었을 때 브라우저 주소의 /project/ 뒤 글자와 위의 '대상 프로젝트'가 같은지 확인하세요.",
  );
  const answer = await askVisible(
    `같으면 ${CONFIRM_WORD} 를 치고 Enter (그 밖의 입력은 멈춤): `,
  );
  if (answer !== CONFIRM_WORD) {
    throw new Error(
      "확인 답이 아니어서 멈췄습니다. 아무것도 바꾸지 않았습니다.",
    );
  }

  const pool = new Pool({
    host: target.host,
    port: target.port,
    user: target.user,
    password: target.password,
    database: target.database,
    max: 1,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    ssl: tls,
  });
  pool.on("error", () => {});
  return { pool, projectRef: target.projectRef };
}
