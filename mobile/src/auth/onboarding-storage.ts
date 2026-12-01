/**
 * "온보딩 필요" 표시 (docs/design-v3/04-account.md 34.3): 승인 대기에서 승인으로 바뀐 것을 본 아이폰에 적는다.
 * 마치거나 건너뛰면 지운다. 도중에 앱을 닫으면 남아 다음에 열 때 다시 온보딩이다. 로그아웃·계정 삭제 때 지운다.
 * 마지막으로 안 상태(known-status-storage)와 같은 파일 저장소다.
 */
import { File, Paths } from "expo-file-system";

const FILE_NAME = "onboarding-needed.json";

function storageFile(): File {
  return new File(Paths.document, FILE_NAME);
}

export function readOnboardingNeeded(): boolean {
  try {
    const file = storageFile();
    return file.exists && JSON.parse(file.textSync()) === true;
  } catch {
    return false;
  }
}

export function writeOnboardingNeeded(needed: boolean): void {
  try {
    const file = storageFile();
    if (!file.exists) {
      if (!needed) return;
      file.create();
    }
    file.writeSync(JSON.stringify(needed));
  } catch {
    // 적지 못하면 온보딩을 건너뛴 것과 같다 (설정에서 같은 값을 바꿀 수 있다)
  }
}
