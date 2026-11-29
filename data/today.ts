import "server-only";

/**
 * 서버에서 "오늘"(한국 날짜)을 구한다 (S4). 서버 컴포넌트와 서버 액션은 getToday, 앱용 API는 getTodayForApi를 쓴다.
 * 브라우저에서는 domain/today.ts의 todayInKorea(new Date())를 쓴다. 둘은 같은 계산이다.
 *
 * E2E 테스트에서는 날짜를 고정할 수 있다 (data/fixed-today.ts). Vercel 배포본에서는 고정되지 않는다.
 */
import { io } from "next/cache";
import { cookies } from "next/headers";
import { todayInKorea } from "../domain/today.ts";
import {
  FIXED_TODAY_COOKIE,
  FIXED_TODAY_HEADER,
  isTodayFixed,
  readFixedToday,
} from "./fixed-today.ts";

export async function getToday(): Promise<string> {
  // Cache Components를 켠 상태에서는 "지금"을 읽기 전에 이 줄이 있어야 한다.
  // 미리 만들어 두는 HTML에 날짜가 구워져 들어가지 않고, 요청마다 새로 계산된다.
  await io();

  if (isTodayFixed(process.env)) {
    const cookie = (await cookies()).get(FIXED_TODAY_COOKIE)?.value;
    const fixed = readFixedToday(process.env, cookie);
    if (fixed !== null) return fixed;
  }
  return todayInKorea(new Date());
}

/**
 * 앱용 API(Route Handler)에서 "오늘"을 구한다 (B2-01 1·4번). 계산은 getToday와 같다.
 *
 * 다른 점은 테스트 도중 날짜를 바꾸는 값을 쿠키가 아니라 머리글 X-E2E-Today에서 읽는 것이다.
 * 앱은 쿠키를 다루지 않는다. 고정이 꺼져 있으면(평소, Vercel 배포본) 머리글은 읽지 않는다 (fixed-today.ts).
 */
export async function getTodayForApi(request: Request): Promise<string> {
  await io();

  if (isTodayFixed(process.env)) {
    const header = request.headers.get(FIXED_TODAY_HEADER) ?? undefined;
    const fixed = readFixedToday(process.env, header);
    if (fixed !== null) return fixed;
  }
  return todayInKorea(new Date());
}
