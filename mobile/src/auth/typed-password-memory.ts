/**
 * 방금 이메일 로그인에 친 비밀번호를 앱 메모리에만 잠깐 둔다 (design-v3 31.8: 임시 비밀번호로 로그인했으면
 * 새 비밀번호 화면의 "임시 비밀번호" 칸을 채워 둔다). 디스크에 적지 않고, 새 비밀번호 화면이 읽은 뒤 지운다.
 * 앱을 닫았다 열면 비어 있다 (그때는 빈칸).
 */
let typed: string | null = null;

export function rememberTypedPassword(password: string): void {
  typed = password;
}

/** 꺼내고 지운다 */
export function takeTypedPassword(): string {
  const value = typed ?? "";
  typed = null;
  return value;
}
