/**
 * 방금 만든 임시 비밀번호 (design-v3 32.4 3번). 앱 메모리에만 두고, 시트를 닫으면 버린다. 기기에 저장하지 않는다.
 * 사용자 관리 화면이 넣고 시트가 읽는다. 시트를 닫으면 화면이 그 사용자 묶음 아래에 완료 문구를 띄운다.
 */
export type IssuedPassword = {
  userId: string;
  name: string;
  password: string;
  /** 쓸 수 있는 마지막 시각 글자 (예: `12.2(화) 14:32`) */
  until: string;
};

let issued: IssuedPassword | null = null;
let closedListener: ((closed: IssuedPassword) => void) | null = null;

export function rememberIssuedPassword(value: IssuedPassword) {
  issued = value;
}

export function readIssuedPassword(): IssuedPassword | null {
  return issued;
}

/** 시트를 닫음: 비밀번호를 버리고 화면에 알린다 */
export function closeIssuedPassword() {
  const closed = issued;
  issued = null;
  if (closed !== null) closedListener?.(closed);
}

export function onIssuedPasswordClosed(
  listener: (closed: IssuedPassword) => void,
): () => void {
  closedListener = listener;
  return () => {
    if (closedListener === listener) closedListener = null;
  };
}
