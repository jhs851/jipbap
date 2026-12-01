/**
 * 로그인 라이브러리 테스트의 요청마다 다른 클라이언트 IP (B3-16).
 *
 * 로그인·신청에는 IP마다 요청 한도가 있다 (data/auth.ts). 한도를 보는 테스트가 아니면 요청마다 새 IP를 실어
 * 한도에 걸리지 않게 한다. 운영에서는 Vercel이 x-forwarded-for를 넣는다.
 */
let next = 0;

export function nextClientIp(): string {
  next += 1;
  return `10.${(next >> 16) & 255}.${(next >> 8) & 255}.${next & 255}`;
}
