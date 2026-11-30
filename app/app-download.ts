/**
 * 운영 주소 안내 화면의 "앱 받기" 단추가 여는 주소 (docs/design-v2.md 23.3, Q48).
 *
 * 지금 앱은 TestFlight 내부 테스트라 공개 설치 링크가 없다(공개 링크는 외부 테스트 그룹에서만 만든다).
 * 그래서 App Store의 TestFlight 앱 페이지를 연다. TestFlight를 여는 URL 스킴(`itms-beta://`)은 공식 문서에 없어 쓰지 않는다.
 * 외부 테스트 공개 링크나 App Store 공개가 생기면 여기 한 곳을 바꾸고, 단추 글자를 "iOS 앱 받기"로, 도움말 줄을 지운다 (23.3).
 */
export const APP_DOWNLOAD = {
  url: "https://apps.apple.com/app/testflight/id899247664",
  label: "TestFlight에서 앱 열기",
} as const;
