"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { CarryingTabBar } from "./carrying-tab-bar";
import { TabBar } from "./tab-bar";

/**
 * 지금 주소를 읽어 지금 화면의 탭을 표시한 하단 탭 막대. 주소를 빌드 때 모르면 멈추므로 <Suspense> 안에 둔다 (bottom-tabs.tsx).
 *
 * 검색 파라미터(보던 주)는 미리 만들어 둔 화면(레시피·설정)에서 알 수 없어 한 겹 더 <Suspense>로 감싼다.
 * 기다리는 동안에도 지금 화면 표시는 보이고, 링크에만 보던 주가 아직 붙지 않는다
 * (node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-search-params.md의 Prerendering).
 */
export function CurrentTabBar() {
  const pathname = usePathname();

  return (
    <Suspense fallback={<TabBar pathname={pathname} />}>
      <CarryingTabBar pathname={pathname} />
    </Suspense>
  );
}
