/**
 * 이 아이폰의 앱에서 오늘 담은 품목 (공통 사실 3: 기기마다 그날만, design-v3 54.2 대상 수). 서버에 저장하지 않는다.
 * 날짜(서버가 준 오늘, 한국 날짜)가 바뀌면 비어 있는 것으로 본다. 집밥 로그아웃 때 지운다(F3-47 4번).
 * 적는 쪽은 담기 흐름(F3-48)이다. 저장소는 다른 기기 값과 같은 expo-file-system 파일 방식이다 (decisions.md 163행).
 */
import { File, Paths } from "expo-file-system";

type CartedToday = { today: string; ingredientIds: readonly number[] };

const FILE_NAME = "coupang-carted-today.json";

function storageFile(): File {
  return new File(Paths.document, FILE_NAME);
}

function isCartedToday(value: unknown): value is CartedToday {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.today === "string" &&
    Array.isArray(record.ingredientIds) &&
    record.ingredientIds.every((id) => Number.isInteger(id))
  );
}

/** 오늘(`today`) 담은 재료 id. 다른 날의 기록이면 비어 있다 */
export function readCartedToday(today: string): ReadonlySet<number> {
  try {
    const file = storageFile();
    if (!file.exists) return new Set();
    const parsed: unknown = JSON.parse(file.textSync());
    if (!isCartedToday(parsed) || parsed.today !== today) return new Set();
    return new Set(parsed.ingredientIds);
  } catch {
    return new Set();
  }
}

export function clearCartedToday(): void {
  try {
    const file = storageFile();
    if (file.exists) file.delete();
  } catch {
    // 다음 날이 되면 어차피 비어 있는 것으로 본다
  }
}
