/**
 * 대화 시트 테스트의 공통 순서: AI가 켜지고 동의한 사람(가짜 서버 기본), 보던 주, 막대를 눌러 시트 열기, 문장 보내기.
 * fireEvent는 끝날 때까지 기다린다 (RNTL 14의 fireEvent는 비동기 act다).
 */
import { fireEvent, screen } from "expo-router/testing-library";
import { requestPlanDay } from "../../navigation/plan-day-request";
import { renderAppWithBar } from "./render-app-with-bar";

/** 그 주·요일을 보며 앱을 연다 (이름은 v2 잠금 때의 것을 그대로 둔다: 테스트 여러 곳이 부른다) */
export async function openUnlockedApp(
  weekStart: string,
  day: string,
  initialUrl = "/",
) {
  requestPlanDay({ kind: "day", weekStart, day });
  return renderAppWithBar(initialUrl);
}

export async function openSheet() {
  const bar = await screen.findByTestId("assistant-bar");
  await fireEvent.press(bar);
  return screen.findByTestId("assistant-sheet");
}

export async function sendText(text: string) {
  await fireEvent.changeText(screen.getByLabelText("말로 시키기 입력"), text);
  await fireEvent.press(screen.getByRole("button", { name: "보내기" }));
}
