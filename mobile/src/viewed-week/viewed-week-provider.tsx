import { type ReactNode, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { weekStartOf } from "../../../domain/date.ts";
import {
  type PlanDayRequest,
  subscribePlanDayRequests,
  takePlanDayRequest,
} from "../navigation/plan-day-request";
import { fetchWeekToShow } from "./fetch-week-to-show";
import { ViewedWeekContext, type ViewedWeekValue } from "./viewed-week-context";
import {
  readViewedWeek,
  type StoredViewedWeek,
  writeViewedWeek,
} from "./viewed-week-storage";

type Phase = "resolving" | "ready" | "failed";

type Viewed = StoredViewedWeek & { today: string };

/**
 * 보던 주와 고른 요일 (docs/design-v2.md 1.3). 식단·장보기 탭이 함께 쓴다 (탭을 옮겨도 유지).
 *
 * - 앱이 뜨면: 기억한 값을 서버(`/api/week-to-show`)에 물어 같은 날이면 그대로, 날짜가 바뀌었으면 오늘 주·오늘로 정한다.
 *   같은 날 앱을 완전히 닫았다 열어도 유지된다 (Q52).
 * - 앱이 다시 나타나면: 지금 값으로 다시 묻는다. 같은 날이면 그대로, 날짜가 바뀌었으면 오늘 주·오늘이 된다.
 *   앱이 앞에 떠 있는 채로 자정이 지나는 것은 보지 않는다 (다음에 다시 나타날 때 바뀐다).
 * - 주·요일을 바꾸면 그때의 서버 오늘을 "고른 날"로 함께 기억한다.
 * - 위젯·알림을 눌러 들어오면(plan-day-request.ts) 그 주·요일이 새 보던 주가 된다 (10.5, 11.3).
 *   위젯의 "오늘"은 서버에 다시 물어 정한다(그사이 날짜가 바뀌었을 수 있다). 처음 묻는 중에 온 부탁은 답을 받은 뒤 들어준다.
 */
export function ViewedWeekProvider({ children }: { children: ReactNode }) {
  const [viewed, setViewed] = useState<Viewed | null>(null);
  const [phase, setPhase] = useState<Phase>("resolving");
  const viewedRef = useRef<Viewed | null>(null);
  // 사용자가 주·요일을 바꾸면 늘어난다. 그 전에 보낸 물음의 답은 버린다 (늦게 온 답이 방금 고른 값을 덮지 않게).
  const changeCountRef = useRef(0);
  // 보일 주가 정해지기 전에 들어온 위젯·알림의 부탁 (정해진 뒤 들어준다)
  const waitingRequestRef = useRef<PlanDayRequest | null>(null);

  function apply(next: Viewed) {
    viewedRef.current = next;
    setViewed(next);
    writeViewedWeek({
      weekStart: next.weekStart,
      day: next.day,
      pickedOn: next.pickedOn,
    });
  }

  async function resolve(remembered: StoredViewedWeek | null) {
    const startedAt = changeCountRef.current;
    const answer = await fetchWeekToShow(remembered);
    if (startedAt !== changeCountRef.current) return;
    if (answer === null) {
      // 이미 보이는 주가 있으면 그대로 둔다. 처음 열 때만 실패 화면이다.
      if (viewedRef.current === null) setPhase("failed");
      return;
    }
    const current = viewedRef.current;
    const unchanged =
      current !== null &&
      current.today === answer.today &&
      current.weekStart === answer.weekStart &&
      current.day === answer.day;
    if (!unchanged) {
      apply({
        today: answer.today,
        weekStart: answer.weekStart,
        day: answer.day,
        pickedOn: answer.today,
      });
    }
    setPhase("ready");
    const waiting = waitingRequestRef.current;
    if (waiting !== null) {
      waitingRequestRef.current = null;
      serve(waiting);
    }
  }

  function serve(request: PlanDayRequest) {
    const current = viewedRef.current;
    if (request.kind === "today") {
      // 아는 오늘로 먼저 옮기고, 서버에 오늘을 다시 묻는다(기억한 값 없이 물으면 오늘 주·오늘이 온다)
      changeCountRef.current += 1;
      if (current !== null) {
        apply({
          today: current.today,
          weekStart: weekStartOf(current.today),
          day: current.today,
          pickedOn: current.today,
        });
      }
      resolve(null);
      return;
    }
    if (current === null) {
      waitingRequestRef.current = request;
      return;
    }
    changeCountRef.current += 1;
    apply({
      today: current.today,
      weekStart: request.weekStart,
      day: request.day,
      pickedOn: current.today,
    });
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: 앱이 뜰 때 한 번만 묻는다.
  useEffect(() => {
    // 앱이 위젯을 눌러 처음 열렸으면 기억한 주 대신 오늘을 묻는다
    const early = takePlanDayRequest();
    if (early?.kind === "today") {
      resolve(null);
    } else {
      waitingRequestRef.current = early;
      resolve(readViewedWeek());
    }
    const unsubscribeRequests = subscribePlanDayRequests(() => {
      const request = takePlanDayRequest();
      if (request !== null) serve(request);
    });
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener("change", (state) => {
      const reappeared = state === "active" && previous !== "active";
      previous = state;
      if (reappeared && viewedRef.current !== null) {
        resolve(viewedRef.current);
      }
    });
    return () => {
      subscription.remove();
      unsubscribeRequests();
    };
  }, []);

  function change(next: Omit<Viewed, "pickedOn" | "today">) {
    const current = viewedRef.current;
    if (current === null) return;
    changeCountRef.current += 1;
    apply({ ...next, today: current.today, pickedOn: current.today });
  }

  const value: ViewedWeekValue = {
    viewed,
    phase,
    retry: () => {
      setPhase("resolving");
      resolve(readViewedWeek());
    },
    goToWeek: (weekStart) => {
      const today = viewedRef.current?.today;
      if (today === undefined) return;
      // 그 주의 기본 요일: 이번 주는 오늘, 다른 주는 월요일 (1.3)
      const day = weekStartOf(today) === weekStart ? today : weekStart;
      change({ weekStart, day });
    },
    pickDay: (day) => {
      const current = viewedRef.current;
      if (current === null) return;
      change({ weekStart: current.weekStart, day });
    },
  };

  return <ViewedWeekContext value={value}>{children}</ViewedWeekContext>;
}
