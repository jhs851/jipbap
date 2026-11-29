/**
 * "오늘 식단" 위젯(docs/design-v2.md 10장)이 받는 값.
 * 위젯은 앱과 따로 도는 실행 환경에서 이 값만 보고 그린다 (stack-v2 F.3: 서버를 부르지 못하고, 바깥 함수·상수를 쓰지 못한다).
 * 그래서 글자·색은 앱(build-today-timeline.ts)이 모두 만들어 넘기고, 위젯은 크기마다 자리에 놓기만 한다.
 */

/** 위젯 바탕·글자 색 (1.4의 토큰 값을 앱이 넣는다) */
export type WidgetPalette = {
  surface: string;
  ink: string;
  inkMuted: string;
  ok: string;
  warn: string;
};

/** 상태 글자의 색 (1.9: 충족 ok, 벗어남 warn, 판정 제외 inkMuted) */
export type WidgetTone = "ok" | "warn" | "muted";

/** 끼니 한 줄. fixed는 치팅밀·외식·스킵 같은 고정 낱말 (10.3: inkMuted 보통 굵기) */
export type WidgetMeal = {
  label: string;
  name: string;
  fixed: boolean;
};

/**
 * 다음 끼니 (10.2 표). 홈 작게의 위 글자·아래 글자.
 * name이 없으면 위 글자 한 줄만 보인다 (`오늘 끼니 끝`).
 * 위젯에 넘기는 값에는 null을 쓰지 않는다: iOS의 공유 저장소(UserDefaults)가 null을 받지 못해 앱이 멈춘다 (없는 값은 칸을 뺀다).
 */
export type WidgetNextMeal = {
  top: string;
  name?: string;
  fixed: boolean;
};

/** 위젯 안의 글자 묶음 (10.3, 10.4). */
export type TodayWidgetContent =
  | {
      kind: "plan";
      /** `수 12.2` */
      date: string;
      /** `1,765` */
      kcal: string;
      /** `단백질 150 g` */
      protein: string;
      /** 다 적는 상태 글자. 판정 제외는 `– 판정 제외`까지만 (10.3) */
      status: string;
      /** 홈 작게의 짧은 표시 (`✓`, `칼↓`, `제외` …) */
      statusShort: string;
      tone: WidgetTone;
      /** 점심, 간식, 저녁 */
      meals: WidgetMeal[];
      next: WidgetNextMeal;
    }
  | {
      /**
       * noPlan: 오늘이 속한 주에 식단이 없다.
       * unknown: 앱이 오늘 값을 넘기지 못했다 (처음 설치, 또는 넘겨 둔 값이 오늘까지 닿지 않음).
       * 가운데 두 줄 (10.4). 홈 중간·작게와 잠금 직사각형의 글이 다를 수 있다.
       */
      kind: "noPlan" | "unknown";
      home: WidgetTwoLines;
      rectangular: WidgetTwoLines;
    };

/** 빈 상태의 두 줄: 위 줄(굵게, ink)과 아래 줄(inkMuted) */
export type WidgetTwoLines = {
  title: string;
  detail: string;
};

export type TodayWidgetProps = {
  palette: { light: WidgetPalette; dark: WidgetPalette };
  /** 위젯을 누르면 여는 주소 (10.5) */
  link: string;
  content: TodayWidgetContent;
  /** 잠금 한 줄의 글자 (10.2 표의 "잠금 한 줄", 10.4) */
  inline: string;
  /** VoiceOver가 위젯 하나를 한 덩어리로 읽는 이름 (10.7). 크기마다 다르다 */
  reader: {
    medium: string;
    small: string;
    rectangular: string;
  };
};
