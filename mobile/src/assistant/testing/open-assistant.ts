/**
 * 대화 시트 테스트의 공통 순서: 잠금을 푼 아이폰, 보던 주, 막대를 눌러 시트 열기, 문장 보내기.
 * fireEvent는 끝날 때까지 기다린다 (RNTL 14의 fireEvent는 비동기 act다).
 */
import { fireEvent, screen } from "expo-router/testing-library";
import { requestPlanDay } from "../../navigation/plan-day-request";
import { UNLOCK_KEY } from "./assistant-fake";
import { renderAppWithBar } from "./render-app-with-bar";
import { secureStoreState } from "./secure-store-mock";

/** 잠금을 푼 아이폰에서 그 주·요일을 보며 앱을 연다 */
export async function openUnlockedApp(
  weekStart: string,
  day: string,
  initialUrl = "/",
) {
  secureStoreState.values.set("ai-lock.unlock-key", UNLOCK_KEY);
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
