/**
 * qa 개발 환경 스크립트가 닿아도 되는 곳 (B3-61 2번). 순수한 값과 함수만 둔다.
 *
 * - 서버: 이 PC의 E2E 서버(127.0.0.1:3100)만. 운영·미리 보기(Vercel) 주소나 다른 호스트는 거절한다.
 * - DB: E2E용 로컬 DB(db/e2e/local-target.ts의 고정 주소, 127.0.0.1:54329)만. 개발·운영 Supabase 주소는 받을 칸이 없다.
 * - Vercel 위에서는 아무것도 하지 않는다.
 */
import { isRunningOnVercel } from "../../db/e2e/local-target.ts";
import { E2E_SERVER_BASE_URL } from "../../db/e2e/server-env.ts";

type Env = Record<string, string | undefined>;

export type TargetCheck =
  | { ok: true; base: string }
  | { ok: false; reason: string };

/** 서버 주소가 이 PC의 E2E 서버인지 본다. 주소를 주지 않으면 E2E 서버 주소다. */
export function checkServerTarget(
  base: string | undefined,
  env: Env,
): TargetCheck {
  if (isRunningOnVercel(env)) {
    return { ok: false, reason: "Vercel에서는 qa 스크립트를 돌리지 않습니다." };
  }
  const raw = base ?? E2E_SERVER_BASE_URL;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: `서버 주소가 아닙니다: ${raw}` };
  }
  const expected = new URL(E2E_SERVER_BASE_URL);
  if (
    url.protocol !== "http:" ||
    url.hostname !== expected.hostname ||
    url.port !== expected.port
  ) {
    return {
      ok: false,
      reason: `이 스크립트는 이 PC의 E2E 서버(${E2E_SERVER_BASE_URL})에만 보냅니다. 받은 주소: ${url.origin} (운영·개발 서버 주소는 거절)`,
    };
  }
  return { ok: true, base: url.origin };
}
