"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { todayInKorea } from "@/domain/today";

interface DayChangeWatcherProps {
  /** 이 화면을 그릴 때 서버가 쓴 오늘 (한국 날짜) */
  today: string;
}

/**
 * 열어 둔 탭이 다시 로드 없이 그대로 나타났을 때 날짜가 바뀌었으면 오늘이 속한 주로 다시 그린다
 * (F5, docs/design.md 1.2, docs/stack.md 10.7의 B). 다시 로드된 경우는 서버가 주소의 `on`으로 판단한다.
 *
 * 화면이 다시 보일 때(visibilitychange) 또는 브라우저가 지난 페이지를 그대로 되살렸을 때(pageshow의 persisted)
 * 브라우저의 한국 날짜(be의 todayInKorea)를 서버의 오늘과 비교한다. 다르면 주소에서 보던 주와 고른 요일을 빼고
 * 다시 불러온다. 서버가 새 오늘로 주를 정하고, 오늘 강조와 고른 요일, "열어봄" 표시(3.4)도 새 오늘을 따른다.
 *
 * 처음 그릴 때는 비교하지 않는다: 폰 시계가 서버와 다르면 다시 불러오기를 되풀이할 수 있어서다.
 * 그리는 것이 없다.
 */
export function DayChangeWatcher({ today }: DayChangeWatcherProps) {
  const router = useRouter();

  useEffect(() => {
    function reloadIfDayChanged() {
      if (todayInKorea(new Date()) === today) return;
      const { pathname, search } = window.location;
      // 주소에 실린 값이 없으면 같은 주소라 다시 불러오기만 한다
      if (search === "") router.refresh();
      else router.replace(pathname, { scroll: false });
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") reloadIfDayChanged();
    }

    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) reloadIfDayChanged();
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [today, router]);

  return null;
}
