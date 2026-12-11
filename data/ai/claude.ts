import "server-only";

/**
 * 앱 AI의 Claude API 연결 (B2-17, docs/api-v2.md 13장). 서버 전용이다. 키는 앱으로 나가지 않는다.
 *
 * - 모델은 Claude Sonnet 5.5 하나다 (2026-12-01 심바 결정: 모델 비교 docs/api-v2.md 13.8에서 Opus 5.5와 정답이 같고
 *   비용이 절반. 그 전은 Opus 5.5, 2026-11-29 컨펌). 지시문·도구·effort는 그대로이고 모델 ID만 바뀌었다.
 *   Sonnet 5.5의 effort 기본값은 high라 부르는 곳마다 effort를 직접 적는다(지금 그렇게 돼 있다).
 * - 키는 환경 변수 ANTHROPIC_API_KEY다 (Vercel Production Secret, 로컬은 .env.local). SDK가 직접 읽는다.
 *   키가 없으면 hasAiKey()가 false이고, AI를 쓰는 곳은 AI 없이 동작하거나 거절한다.
 * - E2E 서버(오늘 고정 E2E_TODAY가 켜졌거나 DB가 E2E용 로컬 DB)에서는 키가 있어도 hasAiKey()가 false다. E2E가 실제 Claude를
 *   부르지 않게 하는 두 번째 막이다 (첫 번째는 db/e2e/server-env.ts가 키를 빈 값으로 넘기는 것). AI 흐름은 가짜 AI(e2e-ai-script.ts)로 돈다.
 * - 클라이언트는 처음 쓸 때 한 번만 만든다 (import만으로는 아무것도 하지 않는다).
 * - 로그에는 사용 토큰 수만 남긴다. 보낸 문장과 받은 내용은 남기지 않는다 (docs/api-v2.md 10.5).
 */
import Anthropic from "@anthropic-ai/sdk";
import { readConnectionTarget } from "../../db/connection-target.ts";
import { isLocalE2eTarget } from "../../db/e2e/local-target.ts";
import { isTodayFixed } from "../fixed-today.ts";

/** 앱 AI가 쓰는 모델 (2026-12-01 심바 결정, api-v2 13.8). 대화 입력·레시피 초안·일요일 판정이 모두 이 모델이다. */
export const AI_MODEL = "claude-sonnet-5-5";

type Env = Record<string, string | undefined>;

/** E2E 서버인지: 오늘 고정이 켜졌거나 앱의 DB가 E2E용 로컬 DB다. 둘 중 하나만 맞아도 참이다 (실제 AI를 막는 쪽으로 넓게). */
function isE2eServer(env: Env): boolean {
  if (isTodayFixed(env)) return true;
  const target = readConnectionTarget(env.DATABASE_URL);
  return target.ok && isLocalE2eTarget(target, env);
}

export function hasAiKey(env: Env = process.env): boolean {
  if (isE2eServer(env)) return false;
  const key = env.ANTHROPIC_API_KEY;
  return key !== undefined && key !== "";
}

let client: Anthropic | undefined;

/** 앱 AI의 Claude 클라이언트. 키는 SDK가 ANTHROPIC_API_KEY에서 읽는다. */
export function getClaudeClient(): Anthropic {
  client ??= new Anthropic();
  return client;
}

/** 호출 하나의 사용량을 로그에 남긴다. 내용은 남기지 않는다. */
export function logAiUsage(
  label: string,
  usage: { input_tokens: number; output_tokens: number },
): void {
  console.info(
    `[AI] ${label}: 입력 ${usage.input_tokens} / 출력 ${usage.output_tokens} 토큰`,
  );
}

/** Anthropic 오류의 짧은 코드 (말로 시키기 기록의 failure_detail, api-v3 19.1). 오류 글은 담지 않는다. */
export function aiErrorDetailOf(
  error: InstanceType<typeof Anthropic.APIError>,
): string {
  if (error instanceof Anthropic.APIConnectionTimeoutError)
    return "sdk_timeout";
  if (error instanceof Anthropic.APIConnectionError) return "connection";
  return error.status === undefined
    ? "connection"
    : `api_error_${error.status}`;
}
