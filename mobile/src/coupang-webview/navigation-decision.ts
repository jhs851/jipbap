/**
 * 앱 웹뷰의 이동 판정 표 (F3-46 4번, decisions 398·399행, docs/stack-v2.md E.15.2).
 *
 * 웹뷰는 `originWhitelist={["*"]}`라 모든 이동(메인 프레임·iframe·링크·새 창)이 라이브러리의 `Linking.openURL`을 거치지 않고
 * `onShouldStartLoadWithRequest` → 이 함수로 온다. 순수 함수로 두어 jest와 Swift 시험 앱(같은 파일을 묶어 JavaScriptCore로 부름)이
 * 같은 표를 쓴다.
 *
 * - `coupang://…`(어느 프레임이든) → 취소. 쿠팡 앱 열기("열겠습니까?" 창)를 막는다. 담기는 이 이동을 취소해도 된다(웹뷰 10-4).
 * - `https://applink.coupang.com/…` → 취소. 메인 프레임이고 `fallbackUrl`이 `https://www.coupang.com/`으로 시작하면 그 주소만 웹뷰에 연다.
 * - http(s)·about·data·blob 밖의 스킴(다른 앱 열기, `ispmobile://` 등) → 취소.
 * - 쿠팡(`coupang.com`, `*.coupang.com`) 밖의 http(s) 메인 프레임 이동 → 취소하고 기록. 저장 웹뷰를 위한 예외 목록은 두지 않는다(398행).
 * - 쿠팡 안의 장바구니·주문·결제 화면은 막지 않는다(397행 ③). iframe의 쿠팡 밖 http(s)는 막지 않는다(광고·보안 문자 등 화면 안 조각).
 */

export type NavigationRequest = {
  url: string;
  /** 라이브러리의 `isTopFrame` (= 요청 주소가 메인 문서 주소와 같음) */
  isTopFrame: boolean;
};

export type NavigationDecision =
  | { kind: "allow" }
  | {
      kind: "cancel";
      reason:
        | "coupang-app-scheme"
        | "applink"
        | "other-scheme"
        | "outside-coupang"
        | "bad-url";
      /** 취소한 뒤 웹뷰에 대신 열 주소 (applink의 fallbackUrl, 쿠팡 첫 화면 쪽만) */
      open?: string;
    };

const WEB_SCHEMES = new Set(["http", "https", "about", "data", "blob"]);
const APPLINK_HOST = "applink.coupang.com";
const FALLBACK_PREFIX = "https://www.coupang.com/";

type ParsedUrl = { scheme: string; host: string | null; query: string };

/**
 * 주소를 스스로 나눈다. React Native의 `URL`은 정규식 흉내라 `https://evil.example/@www.coupang.com/`의 호스트를
 * `www.coupang.com`으로 읽고, Swift 시험 앱의 JavaScriptCore에는 `URL`이 없다 — 그래서 jest·앱·시험 앱이 같은 답을 내도록
 * 이 함수 하나로 읽는다. 호스트는 `//` 뒤 첫 `/` `\` `?` `#` 앞까지에서 마지막 `@` 앞(사용자 정보)과 `:포트`를 뺀 것이다.
 */
export function parseUrl(url: string): ParsedUrl | null {
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(url.trim());
  if (!schemeMatch) return null;
  const scheme = schemeMatch[1].toLowerCase();
  const rest = url.trim().slice(schemeMatch[0].length);
  const queryStart = rest.indexOf("?");
  const hashStart = rest.indexOf("#");
  const query =
    queryStart === -1 || (hashStart !== -1 && hashStart < queryStart)
      ? ""
      : rest.slice(
          queryStart + 1,
          hashStart > queryStart ? hashStart : undefined,
        );
  if (scheme !== "http" && scheme !== "https") {
    return { scheme, host: null, query };
  }
  const afterSlashes = /^[/\\]{2}([^/\\?#]*)/.exec(rest);
  if (!afterSlashes) return null;
  const authority = afterSlashes[1];
  const hostAndPort = authority.slice(authority.lastIndexOf("@") + 1);
  const host = hostAndPort.replace(/:\d*$/, "").toLowerCase();
  if (host === "") return null;
  return { scheme, host, query };
}

function queryParam(query: string, name: string): string | null {
  for (const part of query.split("&")) {
    const equals = part.indexOf("=");
    const key = equals === -1 ? part : part.slice(0, equals);
    if (key !== name) continue;
    try {
      return decodeURIComponent(part.slice(equals + 1).replace(/\+/g, " "));
    } catch {
      return null;
    }
  }
  return null;
}

export function isCoupangHost(host: string): boolean {
  return host === "coupang.com" || host.endsWith(".coupang.com");
}

export function decideNavigation({
  url,
  isTopFrame,
}: NavigationRequest): NavigationDecision {
  const parsed = parseUrl(url);
  if (parsed === null) return { kind: "cancel", reason: "bad-url" };
  if (parsed.scheme === "coupang") {
    return { kind: "cancel", reason: "coupang-app-scheme" };
  }
  if (!WEB_SCHEMES.has(parsed.scheme)) {
    return { kind: "cancel", reason: "other-scheme" };
  }
  if (parsed.host === null) return { kind: "allow" };
  if (parsed.host === APPLINK_HOST) {
    const fallback = queryParam(parsed.query, "fallbackUrl");
    if (
      isTopFrame &&
      fallback?.startsWith(FALLBACK_PREFIX) &&
      parseUrl(fallback)?.host === "www.coupang.com"
    ) {
      return { kind: "cancel", reason: "applink", open: fallback };
    }
    return { kind: "cancel", reason: "applink" };
  }
  if (isTopFrame && !isCoupangHost(parsed.host)) {
    return { kind: "cancel", reason: "outside-coupang" };
  }
  return { kind: "allow" };
}
