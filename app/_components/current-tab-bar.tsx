"use client";

import { usePathname } from "next/navigation";
import { TabBar } from "./tab-bar";

/** 지금 주소를 읽어 지금 화면의 탭을 표시한 하단 탭 막대. 주소를 빌드 때 모르면 멈추므로 <Suspense> 안에 둔다 (bottom-tabs.tsx) */
export function CurrentTabBar() {
  return <TabBar pathname={usePathname()} />;
}
