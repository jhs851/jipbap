/**
 * 대화 막대가 보이는 앱 (테스트용). 테스트 파일에서 app-tabs를 app-tabs-with-bar로 바꿔 끼운 뒤 쓴다.
 */
import { renderRouter } from "expo-router/testing-library";

export function renderAppWithBar(initialUrl = "/") {
  return renderRouter("./src/app", { initialUrl });
}
