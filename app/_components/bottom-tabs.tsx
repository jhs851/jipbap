import { Suspense } from "react";
import { CurrentTabBar } from "./current-tab-bar";
import { TabBar } from "./tab-bar";

/**
 * 하단 탭 (docs/design.md 1.1). 루트 레이아웃에 있어 모든 화면에 보인다.
 *
 * 경로에 빌드 때 알 수 없는 값이 있는 화면(레시피 수정 `/recipes/12`)에서는 지금 주소(usePathname)를 미리 만들어 두는
 * 화면(정적 셸)에서 알 수 없어 그 부분이 멈춘다. 그래서 주소를 읽는 쪽을 <Suspense>로 감싸고, 기다리는 동안에는 지금 화면 표시만
 * 없는 같은 막대를 보인다 (자리와 높이가 같아 화면이 흔들리지 않는다). 주소를 아는 화면에서는 기다리지 않는다
 * (node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-pathname.md의 Cache Components).
 */
export function BottomTabs() {
  return (
    <Suspense fallback={<TabBar pathname={null} />}>
      <CurrentTabBar />
    </Suspense>
  );
}
