import { io } from "next/cache";
import { getSettings } from "@/data/settings";
import { getStapleSettingsView } from "@/data/staples";
import { SettingsForm } from "./settings-form";
import { StapleCard } from "./staple-card";

/**
 * 설정 화면의 내용 (docs/design.md 5.1). 서버 컴포넌트다.
 * 읽기가 실패하면 예외가 error.tsx(오류 화면)로 간다 (5.4).
 */
export async function SettingsScreen() {
  // DB 값이 미리 만들어 두는 화면(정적 셸)에 구워지지 않게 한다. 빌드 중에는 여기서 멈춰 DB에 접속하지 않는다
  await io();
  const [settings, stapleView] = await Promise.all([
    getSettings(),
    getStapleSettingsView(),
  ]);

  return (
    <div className="flex flex-col gap-2 pb-6">
      <SettingsForm settings={settings} />
      <StapleCard view={stapleView} />
    </div>
  );
}
