/**
 * "마지막으로 안 상태" (docs/design-v3/01-account-entry.md 31.2): `GET /api/me`의 status를 그 아이폰에 적어 둔다.
 * 쓰는 곳: 앱을 열 때 승인된 사람은 기다리지 않고 바로 식단 탭(31.2 1번), 401을 받았을 때 무엇이 일어났는지 짐작하기(31.7).
 * 비밀 값이 아니라서 보던 주(viewed-week-storage)와 같은 파일 저장소를 쓴다. 로그아웃하거나 31.7 안내를 띄운 뒤 지운다.
 */
import { File, Paths } from "expo-file-system";
import {
  ACCOUNT_STATUSES,
  type AccountStatus,
} from "../../../domain/account.ts";

const FILE_NAME = "known-account-status.json";

function storageFile(): File {
  return new File(Paths.document, FILE_NAME);
}

function isAccountStatus(value: unknown): value is AccountStatus {
  return (ACCOUNT_STATUSES as readonly unknown[]).includes(value);
}

export function readKnownStatus(): AccountStatus | null {
  try {
    const file = storageFile();
    if (!file.exists) return null;
    const parsed: unknown = JSON.parse(file.textSync());
    return isAccountStatus(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeKnownStatus(status: AccountStatus): void {
  try {
    const file = storageFile();
    if (!file.exists) file.create();
    file.writeSync(JSON.stringify(status));
  } catch {
    // 적지 못하면 다음에 열 때 /api/me를 기다린다
  }
}

/** 지운다 (빈 값 null을 적는다. 다른 저장 파일과 같은 읽기·쓰기만 쓴다) */
export function clearKnownStatus(): void {
  try {
    const file = storageFile();
    if (file.exists) file.writeSync("null");
  } catch {
    // 지우지 못하면 다음 /api/me가 덮어쓴다
  }
}
