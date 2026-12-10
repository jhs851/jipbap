/**
 * 이 아이폰의 앱에서 오늘 담은 품목 (공통 사실 3: 기기마다 그날만, design-v3 54.2 대상 수). 서버에 저장하지 않는다.
 * 날짜(서버가 준 오늘, 한국 날짜)가 바뀌면 비어 있는 것으로 본다. 집밥 로그아웃 때 지운다(F3-47 4번).
 * 적는 쪽은 담기 흐름(F3-48, 결과가 나온 때 cart-run-model.ts `cartedIdsOf`)이다. 저장소는 다른 기기 값과 같은 expo-file-system 파일 방식이다 (decisions.md 163행).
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

/** 오늘 담은 품목을 더한다 (그날 기록에 합친다. 다른 날 기록은 버린다). 적지 못해도 담기 결과는 그대로 보인다 */
export function addCartedToday(
  today: string,
  ingredientIds: readonly number[],
): void {
  if (ingredientIds.length === 0) return;
  const merged = new Set([...readCartedToday(today), ...ingredientIds]);
  try {
    const file = storageFile();
    if (!file.exists) file.create();
    file.writeSync(
      JSON.stringify({
        today,
        ingredientIds: [...merged],
      } satisfies CartedToday),
    );
  } catch {
    // 적지 못하면 같은 날 다시 대상이 될 수 있다 — 결과 목록과 장바구니 안내가 이미 보인다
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
