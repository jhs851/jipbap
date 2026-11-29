import { useEffect, useSyncExternalStore } from "react";
import { z } from "zod";

/**
 * 쿠팡 "열어봄" 표시의 기억 (docs/design.md 3.4, V4, N7).
 *
 * - 브라우저의 localStorage 한 칸에만 둔다. DB에는 저장하지 않는다 (F-13 5번).
 *   쿠팡에 다녀와 페이지가 다시 로드되거나 탭을 닫았다 다시 열어도 같은 날이면 남는다.
 * - 주마다 따로 기억한다: `weeks[weekStart]`에 그 주에서 연 재료 id를 모은다 (N7).
 * - 날짜가 바뀌면 모두 지운다: 저장할 때 서버가 준 오늘(view.today)을 함께 적고, 읽을 때 오늘과 다르면
 *   비어 있는 것으로 보고 그 칸을 지운다. 오늘을 브라우저 시계가 아니라 서버 값으로 판단해야 B-20의
 *   getToday(E2E에서는 e2e-today 쿠키)와 어긋나지 않는다.
 * - 서버에서 그릴 때와 하이드레이션 중에는 표시가 없고, 그 직후 브라우저 값으로 다시 그린다.
 */

const STORAGE_KEY = "jipbap:coupang-opened";

const savedSchema = z.object({
  today: z.string(),
  weeks: z.record(z.string(), z.array(z.number().int())),
});

type Saved = z.infer<typeof savedSchema>;

const listeners = new Set<() => void>();
// localStorage를 쓸 수 없을 때(막힌 저장소, 용량 초과)는 이 탭의 메모리에만 둔다. 다시 로드하면 사라진다
let memoryRaw: string | null = null;
let storageBroken = false;

function readRaw(): string | null {
  if (storageBroken) return memoryRaw;
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    storageBroken = true;
    return memoryRaw;
  }
}

function writeRaw(raw: string | null) {
  memoryRaw = raw;
  if (!storageBroken) {
    try {
      if (raw === null) window.localStorage.removeItem(STORAGE_KEY);
      else window.localStorage.setItem(STORAGE_KEY, raw);
    } catch {
      storageBroken = true;
    }
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // 같은 브라우저의 다른 탭에서 연 것도 반영한다
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** 저장된 값이 오늘 것이면 돌려주고, 없거나 깨졌거나 다른 날 것이면 null */
function savedForToday(raw: string | null, today: string): Saved | null {
  if (raw === null) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = savedSchema.safeParse(json);
  if (!parsed.success || parsed.data.today !== today) return null;
  return parsed.data;
}

/**
 * @param weekStart 보고 있는 주의 월요일 (view.weekStart)
 * @param today 서버의 오늘 (view.today)
 * @returns 그 주에서 연 재료 id들과, 쿠팡 버튼을 눌렀을 때 부를 함수
 */
export function useOpenedCoupang(weekStart: string, today: string) {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const saved = savedForToday(raw, today);
  const opened: ReadonlySet<number> = new Set(saved?.weeks[weekStart] ?? []);

  // 다른 날(또는 깨진) 기록이면 지운다 (N7)
  useEffect(() => {
    if (raw !== null && savedForToday(raw, today) === null) writeRaw(null);
  }, [raw, today]);

  function markOpened(ingredientId: number) {
    if (opened.has(ingredientId)) return;
    const next: Saved = {
      today,
      weeks: { ...saved?.weeks, [weekStart]: [...opened, ingredientId] },
    };
    writeRaw(JSON.stringify(next));
  }

  return { opened, markOpened };
}
