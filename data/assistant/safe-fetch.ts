import "server-only";

/**
 * 사용자가 준 링크를 서버가 대신 읽기 (B2-33, docs/api-v2.md 10.10). 서버 전용이다. Node 내장 모듈만 쓴다.
 *
 * 서버가 사용자가 준 주소로 요청을 보내면, 그 주소가 서버 안쪽(내부 망, 이 컴퓨터, 클라우드의 메타데이터 주소)을 가리킬 때
 * 바깥 사람이 서버를 통해 안쪽을 들여다볼 수 있다 (SSRF, server-side request forgery). 그래서 다음을 지킨다.
 *
 * 1. 주소 모양: http·https만, 기본 포트(80·443)만, 주소 안의 아이디·비밀번호는 받지 않는다.
 * 2. 닿을 곳: 이름을 IP로 풀어 **풀린 IP 전부가 공개 주소일 때만** 간다. 내부·이 컴퓨터·링크 로컬(메타데이터 169.254.169.254)·
 *    사설·공유(CGNAT)·문서용·멀티캐스트·예약 범위와 IPv6의 같은 범위(::1, fc00::/7, fe80::/10, IPv4를 품은 주소)를 막는다.
 * 3. DNS rebinding(검사할 때와 연결할 때 이름이 다른 IP로 풀리게 하는 수법)을 막으려고, **검사한 그 IP로 연결한다**
 *    (http.request의 lookup을 바꿔 끼운다). TLS 인증서 확인은 원래 이름으로 한다.
 * 4. 넘겨주기(redirect)는 직접 따라가며 3번까지, 매번 1·2·3을 다시 검사한다.
 * 5. 크기·시간·형식: 받은 본문(압축을 푼 뒤) 1 MB까지, 전체 8초까지, HTML·글자만 (PDF·그림은 거절).
 * 읽은 내용은 지시가 아니라 자료다. 이 파일은 글자만 돌려주고, 그 글자로 무엇을 할지는 부르는 쪽이 정한다.
 */
import { lookup as dnsLookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

/** 받는 본문의 최대 크기 (압축을 푼 뒤). 레시피 페이지는 보통 수백 KB 안쪽이다 (be 판단). */
export const MAX_PAGE_BYTES = 1_000_000;
/** 한 링크를 읽는 데 쓰는 최대 시간 (넘겨주기 포함). Vercel 함수 안에서 AI 호출이 이어서 돌 시간을 남긴다 (be 판단). */
export const PAGE_TIMEOUT_MS = 8_000;
/** 따라가는 넘겨주기의 최대 횟수. */
export const MAX_REDIRECTS = 3;

/** 막는 IP 범위 (IANA 특수 용도 주소 표, RFC 6890 등). IPv4를 품은 IPv6(::ffff:0:0/96)는 BlockList가 IPv4 범위로 본다. */
function buildBlockList(): BlockList {
  const list = new BlockList();
  const v4: [string, number][] = [
    ["0.0.0.0", 8], // 이 네트워크
    ["10.0.0.0", 8], // 사설
    ["100.64.0.0", 10], // 공유(CGNAT)
    ["127.0.0.0", 8], // 이 컴퓨터
    ["169.254.0.0", 16], // 링크 로컬 (클라우드 메타데이터 169.254.169.254)
    ["172.16.0.0", 12], // 사설
    ["192.0.0.0", 24], // IETF 프로토콜용
    ["192.0.2.0", 24], // 문서용
    ["192.88.99.0", 24], // 6to4 중계
    ["192.168.0.0", 16], // 사설
    ["198.18.0.0", 15], // 시험용
    ["198.51.100.0", 24], // 문서용
    ["203.0.113.0", 24], // 문서용
    ["224.0.0.0", 4], // 멀티캐스트
    ["240.0.0.0", 4], // 예약, 255.255.255.255 포함
  ];
  for (const [address, prefix] of v4) list.addSubnet(address, prefix, "ipv4");
  const v6: [string, number][] = [
    ["::", 128], // 정해지지 않음
    ["::1", 128], // 이 컴퓨터
    ["64:ff9b::", 96], // IPv4를 품은 NAT64
    ["64:ff9b:1::", 48], // 지역 NAT64
    ["100::", 64], // 버림용
    ["2001::", 32], // Teredo (IPv4를 품음)
    ["2001:db8::", 32], // 문서용
    ["2002::", 16], // 6to4 (IPv4를 품음)
    ["fc00::", 7], // 고유 로컬(사설)
    ["fe80::", 10], // 링크 로컬
    ["ff00::", 8], // 멀티캐스트
  ];
  for (const [address, prefix] of v6) list.addSubnet(address, prefix, "ipv6");
  return list;
}

const BLOCKED = buildBlockList();

/** 공개 주소인가. IP가 아니면 false. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return false;
  return !BLOCKED.check(address, family === 4 ? "ipv4" : "ipv6");
}

export type ResolvedAddress = { address: string; family: 4 | 6 };

/** 이름 풀기. 테스트에서 바꿔 끼운다 (시험용 이름을 127.0.0.1로 푸는 등). */
export type ResolveHost = (hostname: string) => Promise<ResolvedAddress[]>;

const resolveWithDns: ResolveHost = async (hostname) => {
  const results = await dnsLookup(hostname, { all: true, verbatim: true });
  return results.map((result) => ({
    address: result.address,
    family: result.family === 6 ? 6 : 4,
  }));
};

export type FetchPageFailure =
  /** 주소 모양이 틀림, http·https가 아님, 기본 포트가 아님, 아이디·비밀번호가 든 주소 */
  | "invalid_url"
  /** 내부·사설·예약 주소로 가거나 그런 IP로 풀리는 이름, 이름을 풀 수 없음 */
  | "blocked_address"
  /** 응답 없음·시간 넘김 */
  | "timeout"
  /** 넘겨주기가 너무 많음 */
  | "too_many_redirects"
  /** 2xx가 아님(로그인 필요 401·403, 없음 404, 서버 오류 등)이나 연결 실패 */
  | "link_unreadable"
  /** 본문이 크기 상한을 넘음 */
  | "too_large"
  /** HTML·글자가 아님 (PDF, 그림 등) */
  | "unsupported_content";

export type FetchPageResult =
  | { ok: true; url: string; contentType: string; body: string }
  | { ok: false; reason: FetchPageFailure };

export type FetchPageOptions = {
  resolve?: ResolveHost;
  /** 테스트에서만: 이 주소·포트를 공개 주소처럼 다룬다 (이 PC에 띄운 시험 서버). 운영에서는 넘기지 않는다. */
  allowForTest?: (address: string, port: number) => boolean;
  timeoutMs?: number;
  maxBytes?: number;
};

const ACCEPTED_TYPES = ["text/html", "application/xhtml+xml", "text/plain"];

/** 주소 모양 검사. 통과하면 URL, 아니면 null. */
export function readLinkUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "") return null;
  return url;
}

function portOf(url: URL): number {
  if (url.port !== "") return Number(url.port);
  return url.protocol === "https:" ? 443 : 80;
}

class FetchStop extends Error {
  readonly reason: FetchPageFailure;
  constructor(reason: FetchPageFailure) {
    super(reason);
    this.reason = reason;
  }
}

/** 이 URL로 가도 되는지 보고, 연결할 IP를 정한다 (풀린 IP 전부가 공개일 때만). */
async function vetTarget(
  url: URL,
  options: FetchPageOptions,
): Promise<ResolvedAddress> {
  const port = portOf(url);
  const allowed = (address: string) =>
    options.allowForTest?.(address, port) === true ||
    ((port === 80 || port === 443) && isPublicAddress(address));
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const literal = isIP(hostname);
  let addresses: ResolvedAddress[];
  if (literal !== 0) {
    addresses = [{ address: hostname, family: literal === 6 ? 6 : 4 }];
  } else {
    try {
      addresses = await (options.resolve ?? resolveWithDns)(hostname);
    } catch {
      throw new FetchStop("blocked_address");
    }
  }
  if (addresses.length === 0) throw new FetchStop("blocked_address");
  if (!addresses.every((item) => allowed(item.address))) {
    // 포트 때문이면 주소 모양 거절, IP 때문이면 막힌 주소
    const portOnly =
      port !== 80 &&
      port !== 443 &&
      addresses.every((item) => isPublicAddress(item.address));
    throw new FetchStop(portOnly ? "invalid_url" : "blocked_address");
  }
  const first = addresses[0];
  if (first === undefined) throw new FetchStop("blocked_address");
  return first;
}

type RawResponse = {
  status: number;
  location: string | null;
  contentType: string;
  body: Buffer;
};

function decoderFor(encoding: string | undefined) {
  switch ((encoding ?? "identity").toLowerCase()) {
    case "identity":
      return null;
    case "gzip":
    case "x-gzip":
      return createGunzip();
    case "deflate":
      return createInflate();
    case "br":
      return createBrotliDecompress();
    default:
      throw new FetchStop("unsupported_content");
  }
}

/** 요청 하나. 검사한 IP로만 연결한다. 본문은 크기 상한까지만 모은다. */
function requestOnce(
  url: URL,
  target: ResolvedAddress,
  maxBytes: number,
  signal: AbortSignal,
): Promise<RawResponse> {
  const pinnedLookup: LookupFunction = (_hostname, options, callback) => {
    if (typeof options === "object" && options.all === true) {
      callback(null, [{ address: target.address, family: target.family }]);
      return;
    }
    callback(null, target.address, target.family);
  };
  const client = url.protocol === "https:" ? https : http;
  return new Promise<RawResponse>((resolve, reject) => {
    const request = client.request(
      url,
      {
        method: "GET",
        lookup: pinnedLookup,
        signal,
        headers: {
          "User-Agent": "jipbap-recipe-reader/1.0",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
          "Accept-Encoding": "gzip, deflate, br",
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const location = response.headers.location ?? null;
        const contentType = String(response.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          response.resume();
          resolve({ status, location, contentType, body: Buffer.alloc(0) });
          return;
        }
        if (status < 200 || status >= 300) {
          response.resume();
          resolve({
            status,
            location: null,
            contentType,
            body: Buffer.alloc(0),
          });
          return;
        }
        const mime = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
        if (!ACCEPTED_TYPES.includes(mime)) {
          response.destroy();
          reject(new FetchStop("unsupported_content"));
          return;
        }
        const declared = Number(response.headers["content-length"] ?? "NaN");
        if (
          Number.isFinite(declared) &&
          declared > maxBytes &&
          !response.headers["content-encoding"]
        ) {
          response.destroy();
          reject(new FetchStop("too_large"));
          return;
        }
        let stream: NodeJS.ReadableStream = response;
        try {
          const decoder = decoderFor(response.headers["content-encoding"]);
          if (decoder !== null) stream = response.pipe(decoder);
        } catch (error) {
          response.destroy();
          reject(error);
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        stream.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            response.destroy();
            reject(new FetchStop("too_large"));
            return;
          }
          chunks.push(chunk);
        });
        stream.on("end", () =>
          resolve({
            status,
            location: null,
            contentType,
            body: Buffer.concat(chunks),
          }),
        );
        stream.on("error", () => reject(new FetchStop("link_unreadable")));
      },
    );
    request.on("error", (error) => {
      if (error instanceof FetchStop) reject(error);
      else if (signal.aborted) reject(new FetchStop("timeout"));
      else reject(new FetchStop("link_unreadable"));
    });
    request.end();
  });
}

function charsetOf(contentType: string): string {
  const match = /charset=([^;]+)/i.exec(contentType);
  return match?.[1]?.trim().replace(/^"|"$/g, "") ?? "utf-8";
}

function decodeBody(body: Buffer, contentType: string): string {
  try {
    return new TextDecoder(charsetOf(contentType)).decode(body);
  } catch {
    return new TextDecoder("utf-8").decode(body);
  }
}

/**
 * 링크 하나를 읽어 글자로 돌려준다. 막힌 주소로는 요청을 보내지 않는다.
 * 실패는 값으로 온다. 예상 못 한 오류만 예외다.
 */
export async function fetchPage(
  raw: string,
  options: FetchPageOptions = {},
): Promise<FetchPageResult> {
  const first = readLinkUrl(raw);
  if (first === null) return { ok: false, reason: "invalid_url" };
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? PAGE_TIMEOUT_MS,
  );
  try {
    let url = first;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const target = await vetTarget(url, options);
      if (controller.signal.aborted) return { ok: false, reason: "timeout" };
      const response = await requestOnce(
        url,
        target,
        options.maxBytes ?? MAX_PAGE_BYTES,
        controller.signal,
      );
      if (response.status >= 300 && response.status < 400) {
        if (response.location === null) {
          return { ok: false, reason: "link_unreadable" };
        }
        const next = readLinkUrl(new URL(response.location, url).toString());
        if (next === null) return { ok: false, reason: "invalid_url" };
        url = next;
        continue;
      }
      if (response.status < 200 || response.status >= 300) {
        return { ok: false, reason: "link_unreadable" };
      }
      return {
        ok: true,
        url: url.toString(),
        contentType: response.contentType,
        body: decodeBody(response.body, response.contentType),
      };
    }
    return { ok: false, reason: "too_many_redirects" };
  } catch (error) {
    if (error instanceof FetchStop) return { ok: false, reason: error.reason };
    if (controller.signal.aborted) return { ok: false, reason: "timeout" };
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
