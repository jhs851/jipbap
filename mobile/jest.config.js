/** 앱 테스트 (docs/stack-v2.md Q-APP6 가: jest-expo + React Native Testing Library). */
module.exports = {
  preset: "jest-expo/ios",
  // 이 맥의 watchman(Homebrew)이 깨져 있어(boost 라이브러리 없음) 파일 찾기에 쓰지 않는다. 테스트 결과와는 무관하다.
  watchman: false,
};
