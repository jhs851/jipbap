import { Suspense } from "react";
import { ScreenTitle } from "../_components/screen-title";
import { SettingsScreen } from "./settings-screen";
import { SettingsSkeleton } from "./settings-skeleton";

/**
 * 설정 화면 (docs/design.md 5장). 제목은 바로 보이고, DB는 요청마다 다른 값이라 <Suspense> 안에서 읽는다.
 * 보던 주는 이 화면에서 쓰지 않는다 (1.2: 하단 탭이 넘겨주기만 한다).
 */
export default function SettingsPage() {
  return (
    <div className="px-4">
      <ScreenTitle>설정</ScreenTitle>
      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsScreen />
      </Suspense>
    </div>
  );
}
