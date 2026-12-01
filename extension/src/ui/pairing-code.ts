/**
 * 연결 칸의 코드와 실패 글 (design-v3 35.3). 판과 작은 창이 같이 쓴다.
 */
import type { PairReply } from "../messages.ts";

export const PAIRING_CODE_LENGTH = 8;

/** 넣은 값에서 숫자만, 앞 8개까지 (띄어쓰기·`-`·붙여 넣은 앞뒤 공백은 무시한다) */
export function pairingDigits(input: string): string {
  return input.replace(/\D/g, "").slice(0, PAIRING_CODE_LENGTH);
}

/** 보일 때는 네 자리마다 띄운다 (`4821 0937`) */
export function formatPairingCode(digits: string): string {
  return digits.length > 4
    ? `${digits.slice(0, 4)} ${digits.slice(4)}`
    : digits;
}

/** 성공이 아닌 답의 글. Retry-After 초는 분으로 올린다 */
export function pairFailureText(
  reply: Exclude<PairReply, { kind: "paired" }>,
): string {
  switch (reply.kind) {
    case "invalid-code":
      return "코드가 맞지 않거나 끝났습니다. 앱에서 새 코드를 받아 넣어 주세요.";
    case "too-many":
      return reply.retryAfterSeconds === null
        ? "시도가 너무 많습니다. 잠시 뒤 다시 해 주세요."
        : `시도가 너무 많습니다. ${Math.max(1, Math.ceil(reply.retryAfterSeconds / 60))}분 뒤 다시 해 주세요.`;
    case "unreachable":
      return "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.";
    case "failed":
      return "연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
  }
}

const PAIR_KINDS = new Set([
  "paired",
  "invalid-code",
  "too-many",
  "unreachable",
  "failed",
]);

/** 서비스 워커의 답. 모양이 틀리거나 답이 없으면 failed */
export function asPairReply(value: unknown): PairReply {
  if (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    PAIR_KINDS.has(value.kind as string)
  ) {
    const reply = value as PairReply;
    if (reply.kind === "too-many") {
      return {
        kind: "too-many",
        retryAfterSeconds:
          typeof reply.retryAfterSeconds === "number"
            ? reply.retryAfterSeconds
            : null,
      };
    }
    return reply;
  }
  return { kind: "failed" };
}
