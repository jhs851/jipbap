import "server-only";

/**
 * 서버에서 "오늘"(한국 날짜)을 구한다 (S4). 서버 컴포넌트와 서버 액션은 이 함수만 쓴다.
 * 브라우저에서는 domain/today.ts의 todayInKorea(new Date())를 쓴다. 둘은 같은 계산이다.
 *
 * E2E 테스트에서는 날짜를 고정할 수 있다 (data/fixed-today.ts). Vercel 배포본에서는 고정되지 않는다.
 */
import { io } from "next/cache";
import { cookies } from "next/headers";
import { todayInKorea } from "../domain/today.ts";
import {
  FIXED_TODAY_COOKIE,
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
