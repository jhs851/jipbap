/**
 * 테스트용 탭: 앱의 탭 그대로에 대화 막대를 함께 그린다. 시스템 탭 바의 부속 막대는 jest에서 그려지지 않으므로
 * (react-native-screens가 네이티브에 넘기는 함수) 이렇게 바꿔 끼운다:
 * `jest.mock("../navigation/app-tabs", () => jest.requireActual("../assistant/testing/app-tabs-with-bar"))`
 */
import { AssistantBar } from "../assistant-bar";

const actual = jest.requireActual<typeof import("../../navigation/app-tabs")>(
  "../../navigation/app-tabs",
);

export function AppTabs() {
  return (
    <>
      <actual.AppTabs />
      <AssistantBar compact={false} />
    </>
  );
}
