/**
 * 마지막으로 읽은 자동 담기 상태 (design-v3 54.10: 로그아웃 경고창 본문을 고를 때 쓴다).
 * 장보기를 읽을 때 서버가 준 `autoCart.state`(B3-54)를 적어 두고, 집밥 로그아웃 때 지운다.
 * 그 아이폰에만 둔다. 저장소는 다른 기기 값과 같은 expo-file-system 파일 방식이다 (decisions.md 163행).
 */
import { File, Paths } from "expo-file-system";

export type AutoCartState = "off" | "consent_required" | "on";

const FILE_NAME = "auto-cart-state.json";
const STATES: readonly AutoCartState[] = ["off", "consent_required", "on"];

function storageFile(): File {
  return new File(Paths.document, FILE_NAME);
}

function isAutoCartState(value: unknown): value is AutoCartState {
  return STATES.some((state) => state === value);
}

export function readLastAutoCartState(): AutoCartState | null {
  try {
    const file = storageFile();
    if (!file.exists) return null;
    const parsed: unknown = JSON.parse(file.textSync());
    return isAutoCartState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeLastAutoCartState(state: AutoCartState): void {
  try {
    const file = storageFile();
    if (!file.exists) file.create();
    file.writeSync(JSON.stringify(state));
  } catch {
    // 기억하지 못하면 로그아웃 경고창이 꺼진 사람의 문장이 될 뿐이다(지우는 동작은 모두에게 한다)
  }
}

export function clearLastAutoCartState(): void {
  try {
    const file = storageFile();
    if (file.exists) file.delete();
  } catch {
    // 다음 사람이 장보기를 읽으면 그 사람의 값으로 바뀐다
  }
}

/** 54.10: 켜진 사람(on·consent_required)은 웹뷰를 본 적이 있을 수 있어 쿠팡 로그인 문장이 든 본문을 본다 */
export function mayHaveCoupangSignIn(state: AutoCartState | null): boolean {
  return state === "on" || state === "consent_required";
}
