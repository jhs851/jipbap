/** 보낼 말 하나의 `Idempotency-Key`: 시각 + 무작위 (8~200자 영문·숫자·`-`, api-v3 8.5). 같은 글을 다시 보내는 동안 같은 값을 쓴다 */
export function newTalkKey(): string {
  const random = Math.random().toString(36).slice(2, 12);
  return `talk-${Date.now().toString(36)}-${random}`;
}
