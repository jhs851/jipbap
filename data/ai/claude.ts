import "server-only";

/**
 * 앱 AI의 Claude API 연결 (B2-17, docs/api-v2.md 13장). 서버 전용이다. 키는 앱으로 나가지 않는다.
 *
 * - 모델은 Claude Opus 5.5 하나다 (2026-11-29 심바 컨펌). 모델 ID는 공식 문서(Models overview)와
 *   설치한 SDK(@anthropic-ai/sdk 1.14.0)의 Model 타입으로 확인했다.
 * - 키는 환경 변수 ANTHROPIC_API_KEY다 (Vercel Production Secret, 로컬은 .env.local). SDK가 직접 읽는다.
 *   키가 없으면 hasAiKey()가 false이고, AI를 쓰는 곳은 AI 없이 동작하거나 거절한다.
 * - 클라이언트는 처음 쓸 때 한 번만 만든다 (import만으로는 아무것도 하지 않는다).
 * - 로그에는 사용 토큰 수만 남긴다. 보낸 문장과 받은 내용은 남기지 않는다 (docs/api-v2.md 10.5).
 */
import Anthropic from "@anthropic-ai/sdk";

/** 앱 AI가 쓰는 모델 (B2-17 컨펌). */
export const AI_MODEL = "claude-opus-5-5";

export function hasAiKey(env: NodeJS.ProcessEnv = process.env): boolean {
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
