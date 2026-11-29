/**
 * 확정 뒤 알림 권한 앞 경고창(docs/design-v2.md 11.4)에서 **나중에**를 골랐는지를 그 아이폰에 기억한다.
 * 고른 뒤에는 다시 저절로 묻지 않는다 (설정의 알림 묶음에서 켤 수 있다). 서버에는 저장하지 않는다.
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
