import { useNavigation } from "expo-router";
import {
  type EventConsumer,
  useHeaderHeight,
} from "expo-router/react-navigation";
import { type RefObject, useEffect, useRef, useState } from "react";
import {
  type HostInstance,
  type ScrollViewInstance,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomAccessoryInset } from "../navigation/bottom-accessory-inset";
import { space } from "../theme/tokens";
import { useReduceMotion } from "../ui/use-reduce-motion";
import { windowBox } from "../ui/window-box";
import type { IngredientReturn } from "./ingredient-return";

/** 스택 화면이 다 나타났을 때 (react-native-screens onAppear) */
type TransitionEvents = {
  transitionEnd: { data: { closing: boolean } };
};

/** 다시 읽기가 끝난 뒤 정할 자리: 돌아온 까닭, 또는 다시 읽기 실패 */
type Target = IngredientReturn | { kind: "failed" };

type Waiting = { settled: Target | null; shown: boolean };

type Edges = {
  /** 내비게이션 막대 아래 끝 (창 기준 y). 맨 위의 스크롤 y는 이 값의 음수 */
  headerBottom: number;
  /** 스크롤 내용을 덮는 아래 막대(탭 바·대화 막대 중 가장 위)의 위 끝 (창 기준 y) */
  barTop: number;
  reduceMotion: boolean;
};

type RevealAfterReturnOptions = {
  scrollRef: RefObject<ScrollViewInstance | null>;
  /** 쓰는 레시피 칸 (레시피 id → 칸 뷰) */
  rowViews: RefObject<Map<number, HostInstance>>;
  /** 머리말 **쓰는 레시피 {n}** */
  headerRef: RefObject<HostInstance | null>;
};

/**
 * 수정 폼에서 돌아온 뒤 스크롤 (design-v3 58.3-1 "돌아온 뒤 스크롤").
 * 저장·비활성화·다시 활성화·삭제에 성공해 돌아오면, 돌아오는 움직임이 끝나고(transitionEnd) 다시 읽기가 끝나
 * 칸이 다시 그려진 뒤 한 번 정한다. 보이는 위 끝은 내비게이션 막대 아래 8, 아래 끝은 아래 막대 위 8 (58.7-5 4번과 같다).
 * 1. 저장·비활성화·다시 활성화: 누른 레시피 칸이 다 보이면 그대로, 아니면 그 칸의 위 끝을 보이는 위 끝에.
 *    (다시 읽은 목록에 그 칸이 없으면 — 폼에서 이 재료 줄을 뺐으면 — 삭제와 같이 머리말로.)
 * 2. 삭제: 머리말 **쓰는 레시피 {n}**이 다 보이면 그대로, 아니면 그 위 끝을 보이는 위 끝에.
 * 3. 다시 읽기 실패: 맨 위로 (실패 알림 줄이 보이게).
 * 움직임은 시스템 스크롤 그대로, 동작 줄이기가 켜져 있으면 바로.
 * 머리 막대 밑으로 지나가는 화면이라 ReadableScroll의 scrollToOverflowEnabled를 켜야 맨 위(음수 y)에서 잘리지 않는다.
 */
export function useRevealAfterReturn({
  scrollRef,
  rowViews,
  headerRef,
}: RevealAfterReturnOptions) {
  const navigation = useNavigation<EventConsumer<TransitionEvents>>();
  const headerBottom = useHeaderHeight();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const barTop = height - insets.bottom - useBottomAccessoryInset();
  const reduceMotion = useReduceMotion();
  const latest = useRef<Edges>({ headerBottom, barTop, reduceMotion });
  latest.current = { headerBottom, barTop, reduceMotion };
  const waiting = useRef<Waiting | null>(null);
  const [ready, setReady] = useState<{ target: Target } | null>(null);

  useEffect(
    () =>
      navigation.addListener("transitionEnd", (event) => {
        const entry = waiting.current;
        if (event.data.closing || entry === null) return;
        entry.shown = true;
        fireIfReady(entry, waiting, setReady);
      }),
    [navigation],
  );

  // 다시 읽은 칸이 그려진 다음 틀에서 잰다
  useEffect(() => {
    if (ready === null) return;
    const frame = requestAnimationFrame(() => {
      void reveal(ready.target, scrollRef, rowViews, headerRef, latest.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [ready, scrollRef, rowViews, headerRef]);

  /** 화면이 다시 나타날 때 부른다. 돌아온 까닭이 없으면(뒤로) 아무것도 하지 않는다 */
  return function afterReturn(
    back: IngredientReturn | null,
    reading: Promise<{ isError: boolean }>,
  ) {
    if (back === null) {
      waiting.current = null;
      return;
    }
    const entry: Waiting = { settled: null, shown: false };
    waiting.current = entry;
    void reading.then((result) => {
      entry.settled = result.isError ? { kind: "failed" } : back;
      fireIfReady(entry, waiting, setReady);
    });
  };
}

/** 돌아오는 움직임과 다시 읽기가 둘 다 끝났으면 자리를 정하게 한다. 그사이 다시 돌아왔으면(새 entry) 옛것은 버린다 */
function fireIfReady(
  entry: Waiting,
  waiting: RefObject<Waiting | null>,
  setReady: (next: { target: Target }) => void,
) {
  if (entry !== waiting.current || !entry.shown || entry.settled === null)
    return;
  waiting.current = null;
  setReady({ target: entry.settled });
}

async function reveal(
  target: Target,
  scrollRef: RefObject<ScrollViewInstance | null>,
  rowViews: RefObject<Map<number, HostInstance>>,
  headerRef: RefObject<HostInstance | null>,
  edges: Edges,
) {
  const scroll = scrollRef.current;
  const content = scroll?.getInnerViewRef() ?? null;
  if (scroll === null || content === null) return;
  const animated = !edges.reduceMotion;
  const top = -edges.headerBottom;
  if (target.kind === "failed") {
    scroll.scrollTo({ y: top, animated });
    return;
  }
  const anchor =
    (target.kind === "row" ? rowViews.current.get(target.recipeId) : null) ??
    headerRef.current;
  if (anchor === null || anchor === undefined) return;
  const [frame, inner, box] = await Promise.all([
    windowBox(scroll),
    windowBox(content),
    windowBox(anchor),
  ]);
  const visibleTop = edges.headerBottom + space.xs;
  const visibleBottom = edges.barTop - space.xs;
  if (box.y >= visibleTop && box.y + box.height <= visibleBottom) return;
  // 내용의 위 끝은 창에서 (스크롤 틀 위 끝 − 지금 y)에 있다
  const current = frame.y - inner.y;
  // 내용 끝이 아래 막대 위 끝보다 위로 올라오지 않게 (scrollToOverflowEnabled라 잘리지 않는다)
  const end = frame.y + inner.height - edges.barTop;
  const wanted = current + box.y - visibleTop;
  scroll.scrollTo({
    y: Math.max(top, Math.min(wanted, Math.max(top, end))),
    animated,
  });
}
