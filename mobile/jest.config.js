/** 앱 테스트 (docs/stack-v2.md Q-APP6 가: jest-expo + React Native Testing Library). */
module.exports = {
  preset: "jest-expo/ios",
  // 이 맥의 watchman(Homebrew)이 깨져 있어(boost 라이브러리 없음) 파일 찾기에 쓰지 않는다. 테스트 결과와는 무관하다.
  watchman: false,
  // 알림·위젯 네이티브 모듈의 동작하는 대역 (앱의 뿌리에서 늘 돈다)
  // 기본 글자 크기(배율 1)로 그린다 (React Native jest 대역의 배율 2 대신)
  // 폰 시계 바꾸기는 JIPBAP_TEST_CLOCK이 있을 때만 (F3-57, scripts/clock-check.sh)
  setupFiles: [
    "<rootDir>/src/testing/shifted-clock.ts",
    "<rootDir>/src/testing/native-module-mocks.ts",
    "<rootDir>/src/testing/web-data-store-fake.ts",
    "<rootDir>/src/testing/window-defaults.ts",
  ],
  // 화면 테스트의 findBy·waitFor 한도 (qa BUG2-03)
  // 글자 대조에서 알림 줄의 줄 바꿈 금지 문자(U+2060)를 뺀다 (design-v3 58.12 3차 fe 1번)
  // 로그인 라이브러리 클라이언트 대역: 기본은 승인된 사람이 로그인한 아이폰 (design-v3 31.2)
  setupFilesAfterEnv: [
    "<rootDir>/src/testing/async-timeouts.ts",
    "<rootDir>/src/testing/auth-client-mock.ts",
    "<rootDir>/src/testing/word-joiner-matches.ts",
  ],
  // qa BUG2-03: 기본 5초는 이 iMac에서 작업자 5개가 앱 전체를 그리는 테스트를 동시에 돌리면 넘었다(143개 실패).
  // 테스트 하나의 한도를 30초로 두고(부하가 큰 때 잰 가장 느린 테스트 약 3.7초의 여러 배), 작업자는 코어의 절반(이 맥 3개)으로 줄인다.
  // 작업자 5개와 3개의 전체 시간은 같았고(44초·43초) 테스트 하나의 시간은 절반이 됐다 (2026-12-01 fe 측정)
  testTimeout: 30000,
  maxWorkers: "50%",
};
