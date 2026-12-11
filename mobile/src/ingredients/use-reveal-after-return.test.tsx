import { act, render, renderHook } from "@testing-library/react-native";
import type { RefObject } from "react";
import type { HostInstance, ScrollViewInstance } from "react-native";
import IngredientRecipeEditRoute from "../app/(app)/settings/ingredient-recipe/[id]";
import type { RecipeFormDone } from "../recipes/recipe-form-screen";
import { space } from "../theme/tokens";
import {
  type IngredientReturn,
  takeIngredientReturn,
} from "./ingredient-return";
import { useRevealAfterReturn } from "./use-reveal-after-return";

// 돌아오는 움직임이 끝남(transitionEnd)을 테스트가 직접 일으킨다
const mockTransitionEnd: ((event: { data: { closing: boolean } }) => void)[] =
  [];
const mockFormDone: { current: ((done: RecipeFormDone) => void) | null } = {
  current: null,
};
jest.mock("expo-router", () => ({
  useNavigation: () => ({
    addListener: (
      _name: string,
      listener: (event: { data: { closing: boolean } }) => void,
    ) => {
      mockTransitionEnd.push(listener);
      return () => {};
    },
  }),
  useLocalSearchParams: () => ({ id: "7" }),
}));
jest.mock("expo-router/react-navigation", () => ({
  useHeaderHeight: () => 100,
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));
jest.mock("../navigation/bottom-accessory-inset", () => ({
  useBottomAccessoryInset: () => 50,
}));
jest.mock("../ui/use-reduce-motion", () => ({ useReduceMotion: () => false }));
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 800, scale: 2, fontScale: 1 }),
}));
jest.mock("../recipes/recipe-form-screen", () => ({
  RecipeFormScreen: (props: { onDone: (done: RecipeFormDone) => void }) => {
    mockFormDone.current = props.onDone;
    return null;
  },
}));

// 보이는 위 끝 = 내비게이션 막대 아래 끝(100) + 8, 아래 끝 = 아래 막대 위 끝(800 − 34 − 50) − 8
const HEADER_BOTTOM = 100;
const VISIBLE_TOP = HEADER_BOTTOM + space.xs;
// 지금 스크롤 y 200 (스크롤 틀 위 끝 0, 내용 위 끝 −200), 내용 높이 3000
const SCROLLED = 200;

/** 창 기준 y·높이를 돌려주는 가짜 뷰. 잰 적이 있는지 본다 */
function fakeView(y: number, height: number) {
  return {
    measureInWindow: jest.fn(
      (cb: (x: number, y: number, w: number, h: number) => void) =>
        cb(0, y, 375, height),
    ),
  };
}

async function setup(
  rows: Map<number, ReturnType<typeof fakeView>>,
  headerY = 40,
) {
  const inner = fakeView(-SCROLLED, 3000);
  const scroll = {
    ...fakeView(0, 800),
    getInnerViewRef: () => inner,
    scrollTo: jest.fn(),
  };
  const header = fakeView(headerY, 30);
  const scrollRef = {
    current: scroll,
  } as unknown as RefObject<ScrollViewInstance | null>;
  const rowViews = {
    current: rows,
  } as unknown as RefObject<Map<number, HostInstance>>;
  const headerRef = { current: header } as unknown as RefObject<HostInstance>;
  const { result } = await renderHook(() =>
    useRevealAfterReturn({ scrollRef, rowViews, headerRef }),
  );
  return { afterReturn: result.current, scroll, header };
}

/** 돌아와 다시 읽기가 끝나고(성공·실패), 돌아오는 움직임이 끝난 뒤 한 틀 */
async function returnWith(
  afterReturn: ReturnType<typeof useRevealAfterReturn>,
  back: IngredientReturn | null,
  isError = false,
) {
  await act(async () => {
    afterReturn(back, Promise.resolve({ isError }));
    for (const listener of mockTransitionEnd)
      listener({ data: { closing: false } });
  });
  await act(async () => {
    jest.runOnlyPendingTimers();
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  mockTransitionEnd.length = 0;
});

afterEach(() => {
  jest.useRealTimers();
});

describe("58.3-1 돌아온 뒤 스크롤: 무엇에 맞추는지 (58.12 3차 fe 3번)", () => {
  it("비활성화·다시 활성화(누른 칸): 칸이 화면 밖이면 그 칸 위 끝을 보이는 위 끝에, 머리말은 재지 않는다", async () => {
    const row = fakeView(900, 120);
    const { afterReturn, scroll, header } = await setup(new Map([[7, row]]));
    await returnWith(afterReturn, { kind: "row", recipeId: 7 });

    expect(row.measureInWindow).toHaveBeenCalled();
    expect(header.measureInWindow).not.toHaveBeenCalled();
    expect(scroll.scrollTo).toHaveBeenCalledWith({
      y: SCROLLED + 900 - VISIBLE_TOP,
      animated: true,
    });
  });

  it("누른 칸이 이미 다 보이면 움직이지 않는다", async () => {
    const row = fakeView(300, 120);
    const { afterReturn, scroll } = await setup(new Map([[7, row]]));
    await returnWith(afterReturn, { kind: "row", recipeId: 7 });

    expect(row.measureInWindow).toHaveBeenCalled();
    expect(scroll.scrollTo).not.toHaveBeenCalled();
  });

  it("삭제: 머리말 쓰는 레시피 {n}의 위 끝을 보이는 위 끝에", async () => {
    const other = fakeView(900, 120);
    const { afterReturn, scroll, header } = await setup(
      new Map([[8, other]]),
      40,
    );
    await returnWith(afterReturn, { kind: "deleted" });

    expect(header.measureInWindow).toHaveBeenCalled();
    expect(other.measureInWindow).not.toHaveBeenCalled();
    expect(scroll.scrollTo).toHaveBeenCalledWith({
      y: SCROLLED + 40 - VISIBLE_TOP,
      animated: true,
    });
  });

  it("줄 뺌(저장했는데 누른 칸이 다시 읽은 목록에 없음): 삭제와 같이 머리말로", async () => {
    const other = fakeView(900, 120);
    const { afterReturn, scroll, header } = await setup(
      new Map([[8, other]]),
      40,
    );
    await returnWith(afterReturn, { kind: "row", recipeId: 7 });

    expect(header.measureInWindow).toHaveBeenCalled();
    expect(scroll.scrollTo).toHaveBeenCalledWith({
      y: SCROLLED + 40 - VISIBLE_TOP,
      animated: true,
    });
  });

  it("다시 읽기 실패: 칸·머리말을 재지 않고 맨 위로 (실패 알림 줄이 보이게)", async () => {
    const row = fakeView(900, 120);
    const { afterReturn, scroll, header } = await setup(new Map([[7, row]]));
    await returnWith(afterReturn, { kind: "row", recipeId: 7 }, true);

    expect(row.measureInWindow).not.toHaveBeenCalled();
    expect(header.measureInWindow).not.toHaveBeenCalled();
    expect(scroll.scrollTo).toHaveBeenCalledWith({
      y: -HEADER_BOTTOM,
      animated: true,
    });
  });

  it("뒤로(고친 것 없음) 돌아오면 움직이지 않는다", async () => {
    const row = fakeView(900, 120);
    const { afterReturn, scroll } = await setup(new Map([[7, row]]));
    await returnWith(afterReturn, null);

    expect(scroll.scrollTo).not.toHaveBeenCalled();
  });
});

describe("58.3-1 폼이 건네는 돌아온 까닭", () => {
  it.each<[RecipeFormDone, IngredientReturn]>([
    ["saved", { kind: "row", recipeId: 7 }],
    ["activeChanged", { kind: "row", recipeId: 7 }],
    ["deleted", { kind: "deleted" }],
  ])("%s → %o", async (done, expected) => {
    await render(<IngredientRecipeEditRoute />);
    mockFormDone.current?.(done);
    expect(takeIngredientReturn()).toEqual(expected);
  });
});
