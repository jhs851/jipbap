/**
 * 카카오 네이티브 앱 키 (tickets-v3 F3-75, SB3-05). 저장소에 적지 않고 빌드 때 환경 변수로 받는다(F3-75 8번, app.config.ts).
 * 키가 없으면 null이다. 그때는 공유 항목을 보이지 않는다: 키가 없는 빌드에는 카카오 설정(URL 스킴)이 없어 공유가 늘 실패하기 때문이다.
 */
export function kakaoAppKey(): string | null {
  const key = process.env.EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY ?? "";
  return key === "" ? null : key;
}
