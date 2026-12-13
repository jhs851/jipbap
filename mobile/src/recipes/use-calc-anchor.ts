import { useHeaderHeight } from "expo-router/react-navigation";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  Keyboard,
  type ScrollViewInstance,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomAccessoryInset } from "../navigation/bottom-accessory-inset";
import { space } from "../theme/tokens";
import { useReduceMotion } from "../ui/use-reduce-motion";

/** 무엇이 끝났는지 (기준 칸과 그 뒤에 할 일이 다르다) */
export type CalcEvent =
  /** 재료로 계산을 누른 결과 (성공·계산할 재료 없음·실패 모두) */
  | { kind: "calc" }
  /** 분량 빈 줄을 채워 저절로 돈 계산의 결과 (design-v3 58.7-5 4번). 결과 줄 스크롤은 useRevealRefill */
  | { kind: "refill"; lineKey: string }
  /** 되돌리기 */
  | { kind: "undo" };

type Edges = {
  /** 내비게이션 막대 아래 끝 (창 기준 y) */
  headerBottom: number;
  /** 스크롤 내용을 덮는 아래 막대(탭 바·대화 막대 중 가장 위)의 위 끝 (창 기준 y) */
  barTop: number;
  reduceMotion: boolean;
};

type Held = {
  event: CalcEvent;
  /** 누르기(입력이 끝나기) 전 기준 칸의 내용 안 y. 기준 칸이 화면 아래로 나가 있었으면 null (1단계 없음, anchorKept) */
  anchorY: number | null;
  /** 그때의 스크롤 자리 (UIScrollView contentOffset.y). 잴 수 없으면 null */
  offset: number | null;
};

type Box = { top: number; bottom: number };

/**
 * 재료로 계산·되돌리기·저절로 돈 계산 뒤의 화면 자리 (docs/design-v2/04-recipes.md 15.3 "계산 뒤 화면 자리", 4.10, design-v3 58.7-5 4번 5).
 * 1단계 (같은 프레임, 움직임 없이): 결과 줄 묶음보다 위의 높이가 바뀌면(목표 범위 경고 줄, 추정·AI 추정 알약) 그 차이만큼
 *   스크롤 자리를 함께 옮겨 기준 칸(재료로 계산 칸, 저절로 돈 계산이면 그 분량 칸이 든 재료 묶음)을 전과 같은 화면 자리에 둔다.
 *   기준 칸이 화면 위로 나가 있어도 붙들고, 화면 아래로 나가 있으면 1단계가 없다 (anchorKept).
 *   경고 줄이 생긴 커밋의 레이아웃 효과에서 새 자리를 재고 ScrollView의 contentOffset 값을 바꾼다. 레이아웃 효과에서 바꾼 상태는
 *   같은 그리기에 들어가므로(새 구조), 밀린 모양이 한 프레임도 그려지지 않는다. scrollTo 명령은 그리기보다 먼저 갈 수 있어 쓰지 않는다.
 * 2단계 (재료로 계산 뒤에만): 결과 줄 묶음이 보이는 영역(내비게이션 막대 아래 8 ~ 아래 막대 위 8) 안에 오게 스크롤한다.
 *   다 보이면 그대로, 묶음이 보이는 높이 안이면 아래 끝(위가 가렸으면 위 끝)을 맞춤, 길면 첫 결과 줄 위 끝, 첫 줄도 길면 그 줄 아래 끝(되돌리기).
 * VoiceOver: 재료로 계산 뒤 첫 결과 줄 문장을 읽는다 (경고 줄은 줄을 세워 그 뒤에, TargetRangeWarning). 되돌리기 뒤 포커스는 재료로 계산 칸.
 *
 * hold는 결과를 폼 상태에 넣는 것과 같은 묶음(같은 콜백) 안에서 불러야 한다: 그때 잰 자리가 "전" 자리다.
 */
export function useCalcAnchor({
  scrollRef,
  firstResultText,
}: {
  scrollRef: RefObject<ScrollViewInstance | null>;
  /** 결과 줄 묶음의 첫 줄 문장 (VoiceOver가 읽는다) */
  firstResultText: string | null;
}) {
  const headerBottom = useHeaderHeight();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const barTop = height - insets.bottom - useBottomAccessoryInset();
  const reduceMotion = useReduceMotion();
  const edges: Edges = { headerBottom, barTop, reduceMotion };

  const buttonRef = useRef<HostInstance>(null);
  const resultsRef = useRef<HostInstance>(null);
  const firstResultRef = useRef<HostInstance>(null);
  const lines = useRef(new Map<string, HostInstance>());
  const held = useRef<Held | null>(null);
  const [heldCount, setHeldCount] = useState(0);
  const [contentOffset, setContentOffset] = useState<
    { x: number; y: number } | undefined
  >(undefined);

  function anchorOf(event: CalcEvent): HostInstance | null {
    return event.kind === "refill"
      ? (lines.current.get(event.lineKey) ?? null)
      : buttonRef.current;
  }

  function hold(event: CalcEvent) {
    held.current = { event, ...measureBefore(event) };
    setHeldCount((count) => count + 1);
  }

  /** 누르기(입력이 끝나기) 전 자리. 잴 수 없으면(jest) 1·2단계 없이 VoiceOver만 */
  function measureBefore(event: CalcEvent): Omit<Held, "event"> {
    const scroll = scrollRef.current;
    const content = scroll?.getInnerViewRef() ?? null;
    const anchor = anchorOf(event);
    if (scroll === null || content === null || !measurable(content)) {
      return { anchorY: null, offset: null };
    }
    const offset = offsetOf(scroll, content);
    if (anchor === null || !measurable(anchor))
      return { anchorY: null, offset };
    const box = anchor.getBoundingClientRect();
    const visibleBottom = Math.min(edges.barTop, keyboardTop(edges.barTop));
    return {
      anchorY: anchorKept(box, visibleBottom)
        ? box.top - content.getBoundingClientRect().top
        : null,
      offset,
    };
  }

  // 결과가 들어간 커밋 (hold와 같은 묶음). 여기서 바꾼 contentOffset은 그 커밋과 함께 그려진다
  // biome-ignore lint/correctness/useExhaustiveDependencies: hold가 부른 커밋에서만 돈다
  useLayoutEffect(() => {
    const current = held.current;
    held.current = null;
    if (current === null) return;
    const scroll = scrollRef.current;
    const content = scroll?.getInnerViewRef() ?? null;
    let offset = current.offset;
    const anchor = anchorOf(current.event);
    if (
      offset !== null &&
      current.anchorY !== null &&
      anchor !== null &&
      scroll !== null &&
      content !== null
    ) {
      const now =
        anchor.getBoundingClientRect().top -
        content.getBoundingClientRect().top;
      const delta = now - current.anchorY;
      // 맨 위보다 위로는 옮기지 않는다 (위에 빈 곳이 생긴다)
      const top = scroll.getBoundingClientRect().top - edges.headerBottom;
      const next = Math.max(top, offset + delta);
      if (Math.abs(next - offset) >= 0.5) {
        offset = next;
        // 전에 준 값과 같으면 ScrollView가 바뀐 값으로 보지 않는다: 보이지 않는 만큼만 비켜 준다
        setContentOffset((previous) => ({
          x: 0,
          y: previous?.y === next ? next + 0.01 : next,
        }));
      }
    }
    const settled = offset;
    if (current.event.kind === "calc") {
      if (firstResultText !== null) {
        AccessibilityInfo.announceForAccessibility(firstResultText);
      }
      // 바뀐 contentOffset이 그려진 뒤에 움직인다 (먼저 보내면 그 값이 움직임을 덮는다)
      if (settled !== null) requestAnimationFrame(() => revealResults(settled));
    }
    if (current.event.kind === "undo") {
      requestAnimationFrame(() => {
        const button = buttonRef.current;
        if (button !== null)
          AccessibilityInfo.sendAccessibilityEvent(button, "focus");
      });
    }
  }, [heldCount]);

  /** 2단계: 결과 줄 묶음이 보이게 (15.3 "계산 뒤 화면 자리" 2단계 1~4) */
  function revealResults(offset: number) {
    const scroll = scrollRef.current;
    const content = scroll?.getInnerViewRef() ?? null;
    const results = resultsRef.current;
    const first = firstResultRef.current;
    if (scroll === null || content === null || results === null) return;
    if (!measurable(results)) return;
    const contentTop = content.getBoundingClientRect().top;
    // 내용 안 y를 창 기준 y로 (스크롤 틀 위 끝 − 스크롤 자리 + 내용 안 y)
    const origin = scroll.getBoundingClientRect().top - offset;
    const inWindow = (view: HostInstance): Box => {
      const box = view.getBoundingClientRect();
      return {
        top: origin + box.top - contentTop,
        bottom: origin + box.bottom - contentTop,
      };
    };
    const visibleTop = edges.headerBottom + space.xs;
    const visibleBottom =
      Math.min(edges.barTop, keyboardTop(edges.barTop)) - space.xs;
    const delta = revealDelta(
      inWindow(results),
      first === null ? null : inWindow(first),
      visibleTop,
      visibleBottom,
    );
    if (delta === 0) return;
    scroll.scrollTo({ y: offset + delta, animated: !edges.reduceMotion });
  }

  return {
    hold,
    contentOffset,
    buttonRef,
    resultsRef,
    firstResultRef,
    /** 재료 묶음마다 (저절로 돈 계산의 기준 칸) */
    lineRef: (key: string) => (view: HostInstance | null) => {
      if (view === null) lines.current.delete(key);
      else lines.current.set(key, view);
    },
  };
}

/**
 * 결과 줄 묶음을 보이는 영역에 넣는 스크롤 양 (양수면 내용을 위로). 15.3 "계산 뒤 화면 자리" 2단계:
 * 1. 다 보이면 0. 2. 묶음이 보이는 높이 안이면 아래 끝을 보이는 아래 끝에(위가 가렸으면 위 끝을 위 끝에).
 * 3. 길면 첫 결과 줄 위 끝을 보이는 위 끝에. 4. 첫 줄 혼자도 길면 그 줄 아래 끝(되돌리기 누르는 영역)을 보이는 아래 끝에.
 */
export function revealDelta(
  group: Box,
  first: Box | null,
  visibleTop: number,
  visibleBottom: number,
): number {
  const room = visibleBottom - visibleTop;
  if (group.top >= visibleTop && group.bottom <= visibleBottom) return 0;
  if (group.bottom - group.top <= room) {
    return group.top < visibleTop
      ? group.top - visibleTop
      : group.bottom - visibleBottom;
  }
  const line = first ?? group;
  if (line.bottom - line.top <= room) return line.top - visibleTop;
  return line.bottom - visibleBottom;
}

/**
 * 기준 칸으로 붙들지 (15.3 1단계 "기준 칸", 2026-12-12 고침): 화면 위로 나가 있어도(내비게이션 막대 밑이나 그 위) 붙든다 — 보던 내용이
 * 그 아래라 제자리에 있다. 화면 아래(보이는 아래 끝 밖)로 나가 있으면 붙들지 않는다 — 숟가락 기다림 동안 위로 스크롤한 경우라
 * 붙들면 보던 위 내용이 움직인다.
 */
export function anchorKept(box: Box, visibleBottom: number): boolean {
  return box.top < visibleBottom;
}

/** 새 구조(Fabric)의 동기 레이아웃 읽기가 있는지 (jest의 가짜 뷰에는 없다) */
function measurable(view: HostInstance): boolean {
  return typeof view.getBoundingClientRect === "function";
}

/** 지금 스크롤 자리: 내용의 위 끝은 창에서 (스크롤 틀 위 끝 − 스크롤 자리)에 있다 */
function offsetOf(scroll: ScrollViewInstance, content: HostInstance): number {
  return (
    scroll.getBoundingClientRect().top - content.getBoundingClientRect().top
  );
}

/** 키보드가 떠 있으면 그 위 끝(완료 막대 포함), 아니면 아래 막대 위 끝 */
function keyboardTop(barTop: number): number {
  return Keyboard.isVisible()
    ? (Keyboard.metrics()?.screenY ?? barTop)
    : barTop;
}
