import { BookOpen, Calendar, Settings, ShoppingBag } from "lucide-react";
import Link from "next/link";

// 순서는 왼쪽부터 식단 / 장보기 / 레시피 / 설정 (docs/design.md 1.1)
const TABS = [
  { href: "/", label: "식단", Icon: Calendar },
  { href: "/shopping", label: "장보기", Icon: ShoppingBag },
  { href: "/recipes", label: "레시피", Icon: BookOpen },
  { href: "/settings", label: "설정", Icon: Settings },
] as const;

// 화면에 딸린 주소(레시피 폼 등)에서도 그 화면의 탭이 지금 화면이다 (docs/design.md 1.1)
function isCurrentScreen(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

interface TabBarProps {
  /** 지금 주소. null이면 아직 모른다(하단 탭을 불러오는 동안): 지금 화면 표시 없이 같은 자리와 높이로 그린다 */
  pathname: string | null;
  /** 탭 링크에 붙여 실어 나를 검색 파라미터 (보던 주와 고른 요일, docs/design.md 1.2). 빈 문자열이면 붙이지 않는다 */
  query?: string;
}

/** 하단 탭 막대의 모양 (docs/design.md 1.1). 지금 주소는 받아서 쓴다 (bottom-tabs.tsx) */
export function TabBar({ pathname, query = "" }: TabBarProps) {
  return (
    // 탭 막대의 스크린리더 이름은 "주요 화면" (docs/design.md 1.1)
    <nav
      aria-label="주요 화면"
      className="sticky bottom-0 border-line border-t bg-canvas pb-safe-area"
    >
      {/* -mt-px: 지금 화면 막대가 위 테두리에 겹쳐 놓이고, 막대 높이가 테두리 포함 56px이 된다 */}
      <ul className="-mt-px flex h-14">
        {TABS.map(({ href, label, Icon }) => {
          const isCurrent =
            pathname !== null && isCurrentScreen(pathname, href);

          return (
            <li key={href} className="flex-1">
              <Link
                href={query === "" ? href : `${href}?${query}`}
                aria-current={isCurrent ? "page" : undefined}
                // 포커스 테두리는 안쪽에 그린다: 아래쪽과 양 끝이 화면 끝이다 (1.7)
                className="pressable focus-inset relative flex h-full flex-col items-center justify-center gap-1 text-ink-muted text-micro aria-[current=page]:font-bold aria-[current=page]:text-accent"
              >
                {isCurrent && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 border-accent border-t-3"
                  />
                )}
                <Icon aria-hidden="true" className="size-5" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
