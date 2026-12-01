/**
 * 쿠팡 "열어봄" 표시의 기억 (docs/design-v2.md 3.4, v1 N7). 그 아이폰에만 둔다 (서버에 저장하지 않는다).
 * - 주마다 따로: `weeks[weekStart]`에 그 주에서 연 재료 id를 모은다.
 * - 날짜(한국 시간)가 바뀌면 모두 지운다: 저장할 때 서버의 오늘을 함께 적고, 읽을 때 오늘과 다르면 비어 있는 것으로 본다.
 * 저장소는 보던 주와 같은 expo-file-system 파일 방식이다 (decisions.md 163행).
 */
import { File, Paths } from "expo-file-system";

export type OpenedCoupang = {
  today: string;
  weeks: Record<string, readonly number[]>;
};

const FILE_NAME = "coupang-opened.json";

function storageFile(): File {
  return new File(Paths.document, FILE_NAME);
}

function isOpenedCoupang(value: unknown): value is OpenedCoupang {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.today !== "string") return false;
  if (typeof record.weeks !== "object" || record.weeks === null) return false;
  return Object.values(record.weeks).every(
    (ids) => Array.isArray(ids) && ids.every((id) => Number.isInteger(id)),
  );
}

export function readOpenedCoupang(): OpenedCoupang | null {
  try {
    const file = storageFile();
    if (!file.exists) return null;
    const parsed: unknown = JSON.parse(file.textSync());
    return isOpenedCoupang(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeOpenedCoupang(value: OpenedCoupang): void {
  try {
    const file = storageFile();
    if (!file.exists) file.create();
    file.writeSync(JSON.stringify(value));
  } catch {
    // 기억하지 못해도 쿠팡은 열린다. 다음에 열 때 표시가 없을 뿐이다.
  }
}

/** 잊는다 (로그아웃·로그인 끝남: 다음 사람에게 앞 사람의 "열어봄"이 보이지 않게, F3-01 6번) */
export function clearOpenedCoupang(): void {
  try {
    const file = storageFile();
    if (file.exists) file.writeSync("null");
  } catch {
    // 다음에 열어봄을 기록할 때 덮인다
  }
}
