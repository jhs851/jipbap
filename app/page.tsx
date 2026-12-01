import { APP_DOWNLOAD } from "./app-download";

/**
 * 웹 화면을 걷어낸 뒤 운영 주소에 남는 한 장 (docs/design-v2.md 23장, D2-16, Q48, F2-30).
 * 첫 화면과 v1 웹 화면이 있던 주소(next.config.ts의 rewrites)에 같은 화면이 보인다.
 * 서버를 부르지 않는 정적 화면이라 로딩·오류 상태가 없다 (23.6). 기기별 덧붙임 줄은 CSS 미디어 질의로만 가른다 (23.4).
 */
export default function AppMovedNotice() {
  return (
    <div className="flex flex-1 flex-col items-center px-4 pt-16 pb-12 text-center tall:justify-center tall:pt-0">
      <picture>
        <source
          srcSet="/app-icon-dark.png"
          media="(prefers-color-scheme: dark)"
        />
        <img
          src="/app-icon-light.png"
          alt="집밥 플래너 앱 아이콘"
          width={96}
          height={96}
          // 어두운 화면에서만 1px 안쪽 테두리 line-strong: 어두운 아이콘 바탕이 페이지 바탕과 비슷해 모양이 사라진다 (23.2 2번)
          className="size-24 rounded-app-icon dark:outline-1 dark:outline-line-strong dark:-outline-offset-1"
        />
      </picture>
      <h1 className="mt-6 text-title">집밥 플래너는 이제 iOS 앱에서 씁니다</h1>
      <p className="mt-3 text-body text-ink-muted">
        식단, 장보기, 레시피, 설정을 모두 아이폰 앱에서 할 수 있습니다. 이 웹
        주소의 화면은 더 이상 쓰지 않습니다.
      </p>
      <a
        href={APP_DOWNLOAD.url}
        className="pressable mt-6 inline-flex h-12 w-full items-center justify-center rounded-control bg-accent font-bold text-body text-on-accent"
      >
        {APP_DOWNLOAD.label}
      </a>
      <p className="mt-3 text-caption text-ink-muted">
        지금은 초대받은 계정만 TestFlight로 받을 수 있습니다. 아이폰에서
        TestFlight 앱을 열면 집밥 플래너가 보입니다.
        <span className="hidden desktop:inline"> 아이폰에서 열어 주세요.</span>
      </p>
      <p className="mt-1 hidden text-caption text-ink-muted standalone:block">
        이 홈 화면 바로가기는 지워도 됩니다.
      </p>
      <hr className="mt-8 w-full border-line" />
      <p className="mt-4 text-caption text-ink-muted">
        PC에서는 Chrome 쿠팡 확장으로 이번 주 장보기 목록을 쿠팡 화면 안에서 볼
        수 있습니다.
      </p>
      {/* 처리방침 (F3-12 1번). 본문 빈칸이 남아 있는 동안 이 주소는 404다 (app/privacy/page.tsx) */}
      <a
        href="/privacy"
        className="mt-4 text-caption text-ink-muted underline underline-offset-2"
      >
        개인정보 처리방침
      </a>
    </div>
  );
}
