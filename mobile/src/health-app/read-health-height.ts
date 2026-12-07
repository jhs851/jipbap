/**
 * 몸 정보 입력 화면의 빈 키 칸을 채울 건강 앱의 최근 키 (design-v3 51.6, F3-33 5번).
 * - 연결했을 때(`healthLinked`)만, 이 기기에서 권한을 물은 뒤에만 읽는다. 이 화면에서 권한 시트를 띄우지 않는다
 * - cm, 소수 첫째 자리로 반올림. 100.0~250.0 cm 밖이면 채우지 않는다
 * - 읽은 키는 화면 칸에만 둔다 (기기에 저장하지 않는다)
 */
import { BODY_FIELD_LIMITS } from "../../../domain/body-profile-input.ts";
import { todayInKorea } from "../../../domain/today.ts";
import { healthAppState } from "./health-app-store";
import { healthAvailable, readLatestHeight, requestStatus } from "./health-kit";

export type HealthHeight = { heightCm: number; date: string };

export async function readHealthHeight(): Promise<HealthHeight | null> {
  if (!healthAppState().linked || !healthAvailable()) return null;
  try {
    if ((await requestStatus()) !== "asked") return null;
    const latest = await readLatestHeight();
    if (latest === null) return null;
    const heightCm = Math.round(latest.value * 10) / 10;
    const limits = BODY_FIELD_LIMITS.heightCm;
    if (heightCm < limits.min || heightCm > limits.max) return null;
    return { heightCm, date: todayInKorea(latest.at) };
  } catch {
    return null;
  }
}
