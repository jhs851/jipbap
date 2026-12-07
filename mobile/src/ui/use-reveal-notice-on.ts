import { useNavigation } from "expo-router";
import type { EventConsumer } from "expo-router/react-navigation";
import { type RefObject, useEffect, useRef } from "react";
import {
  type HostInstance,
  type ScrollViewInstance,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomAccessoryInset } from "../navigation/bottom-accessory-inset";
import { space } from "../theme/tokens";
import { useReduceMotion } from "./use-reduce-motion";

/** 스택 화면이 다 나타났을 때 (react-native-screens onAppear) */
type TransitionEvents = {
  transitionEnd: { data: { closing: boolean } };
};

type Box = { y: number; height: number };

type RevealState = {
  notice: unknown;
  visibleTop: number;
  visibleBottom: number;
  reduceMotion: boolean;
  headingRef: RefObject<HostInstance | null> | null;
};

function windowBox(view: HostInstance): Promise<Box> {
  return new Promise((resolve) => {
    view.measureInWindow((_x, y, _width, height) => resolve({ y, height }));
  });
}

type RevealNoticeOptions = {
  /** 완료 알림 줄. 바뀌어 null이 아니게 된 채로 화면이 다시 나타나면 움직인다 */
  notice: unknown;
  scrollRef: RefObject<ScrollViewInstance | null>;
  /** 알림 줄 */
  noticeRef: RefObject<HostInstance | null>;
  /** 알림 줄이 붙은 묶음의 머리말. null이면 맨 위로 (1번 하루 기준 묶음, 49.2처럼 알림이 목록 맨 위) */
  headingRef: RefObject<HostInstance | null> | null;
  /** 보이는 영역 위 끝(창 기준 y): 머리 막대 아래 끝, 막대가 없으면 위 안전 영역. 맨 위의 스크롤 y는 이 값의 음수 */
  visibleTop: number;
};

/**
 * 완료 알림 줄과 함께 돌아올 때의 스크롤 (design-v3 48.2: 몸 정보 화면, 온보딩, 49.2 몸무게 기록 화면).
 * 1. 알림 줄이 붙은 묶음의 머리말을 보이는 영역 위 끝(막대 바로 아래)으로. 머리말이 없으면(headingRef null) 맨 위로.
 * 2. 그래도 알림 줄 아래 끝이 보이는 영역 아래 끝(떠 있는 탭 바·말로 시키기 막대의 위 끝)보다 아래이면,
 *    알림 줄 아래 끝이 그 끝에서 16 위에 오도록 더 내린다 (알림 줄이 보이는 것이 머리말보다 먼저).
 * 알림은 앞 화면이 아직 위에 있을 때 정해지므로, 돌아오는 움직임이 끝난 뒤(transitionEnd) 움직여 사람이 스크롤을 보게 한다.
 * 같은 알림으로는 한 번만. 움직임은 시스템 스크롤 그대로, 동작 줄이기가 켜져 있으면 바로.
 * 머리 막대 밑으로 지나가는 화면은 ReadableScroll의 scrollToOverflowEnabled를 켜야 맨 위(음수 y)에서 잘리지 않는다.
 */
export function useRevealNoticeOn({
  notice,
  scrollRef,
  noticeRef,
  headingRef,
  visibleTop,
}: RevealNoticeOptions): void {
  const reduceMotion = useReduceMotion();
  const navigation = useNavigation<EventConsumer<TransitionEvents>>();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // 탭 화면 안의 아래 안전 영역이 탭 바까지, 그 위 막대만큼 더 (bottom-accessory-inset)
  const visibleBottom = height - insets.bottom - useBottomAccessoryInset();
  const latest = useRef<RevealState>({
    notice,
    visibleTop,
    visibleBottom,
    reduceMotion,
    headingRef,
  });
  latest.current = {
    notice,
    visibleTop,
    visibleBottom,
    reduceMotion,
    headingRef,
  };
  const scrolledFor = useRef<unknown>(null);

  // 알림이 지워지면 다음 알림은 글이 같아도 다시 움직인다
  useEffect(() => {
    if (notice === null) scrolledFor.current = null;
  }, [notice]);

  useEffect(
    () =>
      navigation.addListener("transitionEnd", (event) => {
        const current = latest.current;
        if (event.data.closing || current.notice === null) return;
        if (scrolledFor.current === current.notice) return;
        scrolledFor.current = current.notice;
        void reveal(scrollRef, noticeRef, current);
      }),
    [navigation, scrollRef, noticeRef],
  );
}

/** 머리말을 위로, 그래도 알림 줄이 가리면 알림 줄 아래 끝을 막대 위 16에 (48.2) */
async function reveal(
  scrollRef: RefObject<ScrollViewInstance | null>,
  noticeRef: RefObject<HostInstance | null>,
  current: RevealState,
) {
  const scroll = scrollRef.current;
  const content = scroll?.getInnerViewRef() ?? null;
  const noticeView = noticeRef.current;
  if (scroll === null || content === null || noticeView === null) return;
  const heading = current.headingRef?.current ?? null;
  const [frame, inner, box, head] = await Promise.all([
    windowBox(scroll),
    windowBox(content),
    windowBox(noticeView),
    heading === null ? Promise.resolve(null) : windowBox(heading),
  ]);
  // 내용의 위 끝은 창에서 (스크롤 틀 위 끝 − 지금 y)에 있다
  const offset = frame.y - inner.y;
  const top = -current.visibleTop;
  let target = head === null ? top : offset + head.y - current.visibleTop;
  const limit = current.visibleBottom - space.md;
  const noticeBottom = box.y + box.height - (target - offset);
  if (noticeBottom > limit) target += noticeBottom - limit;
  // 내용 끝이 보이는 영역 아래 끝보다 위로 올라오지 않게 (scrollToOverflowEnabled라 잘리지 않는다)
  const end = frame.y + inner.height - current.visibleBottom;
  target = Math.max(top, Math.min(target, end));
  scroll.scrollTo({ y: target, animated: !current.reduceMotion });
}
