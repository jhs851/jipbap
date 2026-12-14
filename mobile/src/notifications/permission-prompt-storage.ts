/**
 * 확정 뒤 알림 권한 앞 경고창(docs/design-v2.md 11.4)에서 **나중에**를 골랐는지를 그 아이폰에 기억한다.
 * 고른 뒤에는 다시 저절로 묻지 않는다 (설정의 알림 묶음에서 켤 수 있다). 서버에는 저장하지 않는다.
 * 로그아웃·계정 삭제 때 지운다 (F3-58, OBS-1): 다음 사람이 처음 확정할 때 다시 묻는다. iOS 권한 자체는 기기 단위라 그대로다.
 * 보던 주와 같은 방법(expo-file-system 동기 파일, viewed-week-storage.ts)이다.
 */
import { File, Paths } from "expo-file-system";

const FILE_NAME = "notification-prompt-declined.json";

function storageFile(): File {
  return new File(Paths.document, FILE_NAME);
}

export function readPromptDeclined(): boolean {
  try {
    const file = storageFile();
    return file.exists && JSON.parse(file.textSync()) === true;
  } catch {
    return false;
  }
}

/** 기억하지 못하면 다음 확정 때 한 번 더 물을 뿐이다 */
export function writePromptDeclined(): void {
  try {
    const file = storageFile();
    if (!file.exists) file.create();
    file.writeSync(JSON.stringify(true));
  } catch {
    // 기억하지 못해도 앱 동작에는 영향이 없다
  }
}

/** 로그아웃·계정 삭제 (clear-local-account-data.ts) */
export function clearPromptDeclined(): void {
  try {
    const file = storageFile();
    if (file.exists) file.writeSync(JSON.stringify(false));
  } catch {
    // 지우지 못하면 다음 사람에게 저절로 묻지 않을 뿐이다 (설정에서 켤 수 있다)
  }
}
