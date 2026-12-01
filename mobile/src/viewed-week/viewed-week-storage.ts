/**
 * 보던 주와 고른 요일을 그 아이폰에 기억한다 (docs/design-v2.md 1.3, Q52: 같은 날이면 앱을 완전히 닫았다 열어도 유지).
 *
 * 명세(1.3)와 스택 문서(stack-v2 F.3)는 `expo-sqlite/kv-store`를 적었지만 지금 개발용 빌드에 expo-sqlite가 없다
 * (네이티브 모듈이라 새 EAS 빌드가 필요하다). 그래서 이미 빌드에 들어 있는 expo-file-system의 동기 파일 읽기·쓰기를 쓴다.
 * 값은 이 파일 하나에만 들어가므로 저장소를 바꾸려면 이 파일만 고치면 된다.
 * 서버에는 저장하지 않는다.
 */
import { File, Paths } from "expo-file-system";
import { isDateString } from "../../../domain/date.ts";

export type StoredViewedWeek = {
  /** 보던 주의 월요일 */
  weekStart: string;
  /** 고른 요일의 날짜 */
  day: string;
  /** 위 두 값을 고른 날 (그때 서버의 오늘). 같은 날인지 판단하는 데 쓴다 */
  pickedOn: string;
};

const FILE_NAME = "viewed-week.json";

function storageFile(): File {
  return new File(Paths.document, FILE_NAME);
}

function isStoredViewedWeek(value: unknown): value is StoredViewedWeek {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    isDateString(record.weekStart) &&
    isDateString(record.day) &&
    isDateString(record.pickedOn)
  );
}

/** 기억한 값. 없거나 읽을 수 없으면 null (그때는 오늘이 속한 주가 보인다). */
export function readViewedWeek(): StoredViewedWeek | null {
  try {
    const file = storageFile();
    if (!file.exists) return null;
    const parsed: unknown = JSON.parse(file.textSync());
    return isStoredViewedWeek(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** 기억한다. 실패해도 화면은 그대로 쓴다 (다음에 열 때 오늘 주가 보일 뿐이다). */
export function writeViewedWeek(value: StoredViewedWeek): void {
  try {
    const file = storageFile();
    if (!file.exists) file.create();
    file.writeSync(JSON.stringify(value));
  } catch {
    // 기억하지 못해도 화면 동작에는 영향이 없다.
  }
}

/** 잊는다 (로그아웃·로그인 끝남, F3-01 6번). 다음에 열면 오늘이 속한 주가 보인다 */
export function clearViewedWeek(): void {
  try {
    const file = storageFile();
    if (file.exists) file.writeSync("null");
  } catch {
    // 다음에 주를 고를 때 덮인다
  }
}
