/**
 * 대화 입력칸의 글 (docs/design-v2.md 16.2 "닫았다 다시 열면"): 시트를 닫았다 다시 열어도 앱이 꺼질 때까지 남는다.
 * 시트는 탭마다의 화면이라 열 때마다 새로 그려지므로 글은 시트 밖에 둔다.
 */
let draft = "";

export function readAssistantDraft(): string {
  return draft;
}

export function writeAssistantDraft(text: string): void {
  draft = text;
}
