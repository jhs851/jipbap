"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PLAN_SEARCH_PARAMS } from "../(plan)/plan-href";
import { TabBar } from "./tab-bar";

// 탭이 실어 나르는 값: 보던 주, 고른 요일, 그 둘을 고른 날 (docs/design.md 1.2, plan-href.ts). 교체 시트(swap)는 싣지 않는다
const CARRIED_PARAMS = [
  PLAN_SEARCH_PARAMS.week,
  PLAN_SEARCH_PARAMS.day,
  PLAN_SEARCH_PARAMS.pickedOn,
] as const;

// 보던 주를 주소로 정하는 화면. 이 두 화면에서는 주소에 값이 없으면 "오늘이 속한 주"라는 뜻이다
const WEEK_SCREENS: ReadonlySet<string> = new Set(["/", "/shopping"]);

function carriedQueryOf(searchParams: URLSearchParams) {
  const carried = new URLSearchParams();
  for (const name of CARRIED_PARAMS) {
    const value = searchParams.get(name);
    if (value !== null) carried.set(name, value);
  }
  return carried.toString();
}

interface CarryingTabBarProps {
  pathname: string;
}

/**
 * 보던 주와 고른 요일을 탭 4개에 실어 나르는 하단 탭 막대 (N4, N6, N8, docs/design.md 1.2, docs/stack.md 10.7).
 *
 * - 지금 주소의 `week`·`day`·`on`을 그대로 탭 링크에 붙인다. 레시피·설정 화면은 이 값을 읽지 않고 넘겨주기만 한다.
 * - 레시피 폼(`/recipes/new` 등)처럼 화면 안의 링크로 와서 주소에 값이 없으면, 마지막으로 본 값을 계속 싣는다.
 *   식단·장보기에서 값이 없으면 오늘 주를 보고 있다는 뜻이라 아무것도 싣지 않는다.
 * - 날짜가 지난 값이어도 그대로 싣는다. 버릴지는 받은 화면의 서버가 be의 resolveWeekToShow로 정한다 (F5).
 */
export function CarryingTabBar({ pathname }: CarryingTabBarProps) {
  const queryInUrl = carriedQueryOf(useSearchParams());
  const [carried, setCarried] = useState(queryInUrl);

  const next =
    WEEK_SCREENS.has(pathname) || queryInUrl !== "" ? queryInUrl : carried;
  // 주소가 바뀔 때 기억도 바꾼다 (렌더 중에 이전 값과 비교해 고치는 방식)
  if (next !== carried) setCarried(next);

  return <TabBar pathname={pathname} query={next} />;
}
