/**
 * 앱과의 연결 (design-v3 35.3~35.5, F3-10). 서비스 워커만 쓴다.
 *
 * - 연결됨 = 확장 토큰이 있다 (token-store.ts).
 * - 연결 칸 위 알림(끝남·끊음)은 `storage.session`에 둔다: 쿠팡 안에서 화면을 옮겨도 남고, 연결하면 사라진다.
 * - 연결이 끝나면(401·403 auto_cart_disabled) 또는 끊으면 기억한 목록·열어봄·담음 표시를 지운다
 *   (다른 계정으로 다시 연결될 수 있어서다, 35.4).
 */
import { browser } from "wxt/browser";
import type {
  ConnectionNotice,
  ConnectionState,
  PairReply,
} from "../messages.ts";
import { pairWithCode, unpair } from "./pairing.ts";
import type { RequestApiDeps } from "./request-api.ts";
import { clearToken, readToken } from "./token-store.ts";

const NOTICE_KEY = "connectionNotice";
/** storage.session에서 계정의 데이터인 기억 (panel-store.ts의 view:·week:, 결과 알림, 채울 일) */
const SESSION_DATA_PREFIXES = ["view:", "week:"];
const SESSION_DATA_KEYS = ["notice", "pendingFill", "fillInProgress"];
/** storage.local의 열어봄·담은 기록 (panel-store.ts, cart-store.ts) */
const LOCAL_DATA_KEYS = ["opened", "cartMarks"];

async function writeConnectionNotice(
  notice: ConnectionNotice | null,
): Promise<void> {
  if (notice === null) await browser.storage.session.remove(NOTICE_KEY);
  else await browser.storage.session.set({ [NOTICE_KEY]: notice });
}

export async function readConnection(): Promise<ConnectionState> {
  const stored = await browser.storage.session.get(NOTICE_KEY);
  const notice = (stored[NOTICE_KEY] as ConnectionNotice | undefined) ?? null;
  return { connected: (await readToken()) !== null, notice };
}

export async function closeConnectionNotice(): Promise<void> {
  await writeConnectionNotice(null);
}

/** 계정의 데이터인 기억을 지운다. 펼침·보던 주(panelUi)와 "모두 담기" 한 번(cartRun)은 둔다 */
async function forgetAccountData(): Promise<void> {
  const session = await browser.storage.session.get(null);
  const sessionKeys = Object.keys(session).filter(
    (key) =>
      SESSION_DATA_KEYS.includes(key) ||
      SESSION_DATA_PREFIXES.some((prefix) => key.startsWith(prefix)),
  );
  if (sessionKeys.length > 0) await browser.storage.session.remove(sessionKeys);
  await browser.storage.local.remove(LOCAL_DATA_KEYS);
}

/** 목록·상품 요청이 연결이 끝났다고 받았을 때 (request-api의 auth.signedOut, 35.4) */
export async function endConnection(): Promise<void> {
  await clearToken();
  await forgetAccountData();
  await writeConnectionNotice("ended");
}

export async function connect(
  deps: RequestApiDeps,
  code: string,
): Promise<PairReply> {
  const reply = await pairWithCode(deps, code);
  if (reply.kind === "paired") await writeConnectionNotice(null);
  return reply;
}

/** 이 PC에서 연결 끊기 (35.5). 서버 응답과 상관없이 지운다 */
export async function disconnect(
  deps: RequestApiDeps,
): Promise<ConnectionState> {
  // 끊기의 401은 "이미 끝남"이라 끝남 알림을 따로 남기지 않는다
  const outcome = await unpair({
    ...deps,
    auth:
      deps.auth === undefined
        ? undefined
        : { readToken: deps.auth.readToken, signedOut: async () => {} },
  });
  await forgetAccountData();
  await writeConnectionNotice(
    outcome === "reported" ? "unpaired" : "unpaired-unreported",
  );
  return readConnection();
}
