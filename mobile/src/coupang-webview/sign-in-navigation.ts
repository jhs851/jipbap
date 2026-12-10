import { parseUrl } from "./navigation-decision";

/** 쿠팡 로그인 판이 여는 주소 (실제 쿠팡 기록의 로그인 화면, 시험 앱 1 out.jsonl 142·288줄) */
export const COUPANG_SIGN_IN_URL = "https://login.coupang.com/login/login.pang";

const SIGN_IN_HOST = "login.coupang.com";
const HOME_HOST = "www.coupang.com";

/**
 * 메인 프레임 주소가 로그인 화면에서 쿠팡 본 화면으로 옮겨 갔는지 (F3-47 1번, decisions 400행).
 * 실제 쿠팡은 로그인을 마치면 `login.coupang.com/login/login.pang` → `www.coupang.com`으로 간다
 * (시험 앱 1 out.jsonl 142→148줄, 288→293줄). 이것만으로 로그인 끝으로 보지 않고 쿠키 이름으로 한 번 더 확인한다.
 */
export function isSignInFinishedMove(from: string | null, to: string): boolean {
  if (from === null) return false;
  return (
    parseUrl(from)?.host === SIGN_IN_HOST && parseUrl(to)?.host === HOME_HOST
  );
}
