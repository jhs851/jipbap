import { useNavigation } from "expo-router";
import type { EventConsumer } from "expo-router/react-navigation";
import { type RefObject, useEffect, useRef } from "react";
import type { ScrollViewInstance } from "react-native";
import { useReduceMotion } from "./use-reduce-motion";

/** 스택 화면이 다 나타났을 때 (react-native-screens onAppear) */
type TransitionEvents = {
  transitionEnd: { data: { closing: boolean } };
};

/**
 * 알림이 생긴 채로 화면이 다시 나타나면 맨 위로 스크롤한다 (design-v3 48.2: 추천 화면에서 돌아와 하루 기준 묶음 아래 완료 알림 줄이 생길 때).
 * 알림은 추천 화면이 아직 위에 있을 때 정해지므로, 가려진 동안이 아니라 돌아오는 움직임이 끝난 뒤(transitionEnd) 움직여
 * 사람이 스크롤을 보게 한다. 같은 알림으로는 한 번만.
 * 움직임은 시스템 스크롤 그대로, 동작 줄이기가 켜져 있으면 바로. top은 맨 위의 y (머리 막대 밑으로 지나가는 화면은 −막대 높이.
 * 그 화면은 ReadableScroll의 scrollToOverflowEnabled를 켜야 0에서 잘리지 않는다).
 */
export function useScrollToTopOn(
  notice: unknown,
  scrollRef: RefObject<ScrollViewInstance | null>,
  top: number,
): void {
  const reduceMotion = useReduceMotion();
  const navigation = useNavigation<EventConsumer<TransitionEvents>>();
  const latest = useRef({ notice, top, reduceMotion });
  latest.current = { notice, top, reduceMotion };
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
        scrollRef.current?.scrollTo({
          y: current.top,
          animated: !current.reduceMotion,
        });
      }),
    [navigation, scrollRef],
  );
}
