import { SymbolView } from "expo-symbols";
import { PixelRatio, Text, useWindowDimensions } from "react-native";
import { font } from "../theme/tokens";
import { nativeAvailability } from "./native-availability";

/** 이 앱이 쓰는 SF Symbols 이름 (docs/design-v2.md 1.8의 목록 안에서만). */
export type SfSymbolName =
  | "chevron.left"
  | "chevron.right"
  | "chevron.up"
  | "chevron.down"
  | "ellipsis"
  // 저장 웹뷰 막대의 "…" 메뉴 단추 (design-v3 55.14-3)
  | "ellipsis.circle"
  | "lock.fill"
  | "exclamationmark.triangle"
  | "exclamationmark.circle.fill"
  | "info.circle.fill"
  | "checkmark.circle.fill"
  | "xmark"
  | "checkmark"
  | "arrow.up.right.square"
  | "chevron.up.chevron.down"
  | "plus"
  | "minus.circle.fill"
  | "sum"
  | "hand.thumbsup.fill"
  | "hand.thumbsdown.fill"
  | "lock.open.fill"
  | "sparkles"
  | "arrow.up.circle.fill"
  // v3 로그인 묶음 (design-v3 31.11)
  | "hourglass"
  | "eye"
  | "eye.slash"
  // v3 묶음 가 (design-v3 36장)
  | "trash"
  // 두 끼 칸의 넷째 줄 (design-v3 38.3)
  | "arrow.turn.down.right"
  | "arrow.turn.up.left"
  // 몸 정보 저장 동의 시트·몸 정보 없음 (design-v3 47.2·48.2, v2 1.8)
  | "heart.text.square"
  // 추천을 낼 수 없을 때 (design-v3 48.4 B)
  | "info.circle"
  // 몸무게 기록이 없을 때 (design-v3 49.2 빈 기록)
  | "scalemass"
  // 사진으로 채우기 칸 (design-v3 60.1, v2 1.8)
  | "camera";

/**
 * expo-symbols의 네이티브 부분이 지금 설치된 빌드에 들어 있는지.
 * 2026-11-29의 개발용·시뮬레이터 빌드에는 없다 (그 뒤에 package.json에 더했다). 새 EAS 빌드를 설치하면 true가 된다.
 * 없는 빌드에서 SymbolView를 그리면 "Unimplemented component" 상자가 나오므로 그리지 않는다.
 */
const symbolsAvailable = nativeAvailability.symbols;

/**
 * 새 빌드 전까지 보이는 임시 글자. 명세의 아이콘이 아니다 (보고에 적었다). 새 빌드를 설치하면 쓰이지 않는다.
 */
const INTERIM_GLYPH: Record<SfSymbolName, string> = {
  "chevron.left": "‹",
  "chevron.right": "›",
  "chevron.up": "˄",
  "chevron.down": "˅",
  ellipsis: "…",
  "ellipsis.circle": "…",
  "lock.fill": "",
  "exclamationmark.triangle": "!",
  "exclamationmark.circle.fill": "!",
  "info.circle.fill": "i",
  "checkmark.circle.fill": "✓",
  xmark: "×",
  checkmark: "✓",
  "arrow.up.right.square": "↗",
  "chevron.up.chevron.down": "↕",
  plus: "+",
  "minus.circle.fill": "−",
  sum: "Σ",
  // 평가 표시(12.3)는 곁의 글자("또 먹을래"·"별로")가 뜻을 맡아 임시 글자를 두지 않는다
  "hand.thumbsup.fill": "",
  "hand.thumbsdown.fill": "",
  // AI 잠금·말로 시키기 (14장, 16장): 곁의 글자("풀림", "말로 시키기")와 단추 이름이 뜻을 맡는다
  "lock.open.fill": "",
  sparkles: "",
  "arrow.up.circle.fill": "↑",
  // 승인 대기 머리 그림(31.6, VoiceOver에서 숨김)과 비밀번호 보이기 단추(이름이 뜻을 맡는다)
  hourglass: "",
  eye: "◉",
  "eye.slash": "◎",
  // 삭제 칸·휴지통 칸: 곁의 글자("삭제", "휴지통")가 뜻을 맡는다
  trash: "",
  // 두 끼 칸 넷째 줄: 곁의 글자("남은 한 끼…", "…에 만든 것")가 뜻을 맡는다
  "arrow.turn.down.right": "",
  "arrow.turn.up.left": "",
  // ① 시트·몸 정보 없음 머리 그림 (VoiceOver에서 숨김, 곁의 제목이 뜻을 맡는다)
  "heart.text.square": "",
  // 추천을 낼 수 없을 때의 머리 그림 (VoiceOver에서 숨김)
  "info.circle": "",
  // 몸무게 기록 빈 화면의 머리 그림 (VoiceOver에서 숨김)
  scalemass: "",
  // 사진으로 채우기 칸: 곁의 글자("사진으로 채우기")가 뜻을 맡는다
  camera: "",
};

type SfSymbolProps = {
  name: SfSymbolName;
  color: string;
  /** 굵기. 기본은 시스템 값(보통). 고르기 목록의 체크 600 (design-v3 37.1) */
  weight?: "semibold";
} & (
  | {
      /** 고정 크기 (1.6 표의 고정 크기 토큰: `size.iconSmall` 13, `size.iconButton` 20, `size.iconState` 32 등) */
      size: number;
      textStyle?: never;
      maxFontScale?: never;
    }
  | {
      /**
       * 글자 옆 아이콘 (1.6 `size.icon.inline`: 글자와 같은 크기, 글자 스타일에 맞춰 커진다).
       * 크기는 그 글자 스타일의 크기 × 기기의 글자 배율이다.
       */
      textStyle: keyof typeof font;
      /** 곁의 글자에 배율 한도가 있으면 같은 한도 (요일 줄 1.3) */
      maxFontScale?: number;
      size?: never;
    }
);

/** SF Symbols 아이콘 하나 (1.8). 뜻은 둘레의 글자나 버튼 이름이 맡으므로 VoiceOver는 읽지 않는다. */
export function SfSymbol(props: SfSymbolProps) {
  const { name, color } = props;
  const scale = useWindowDimensions().fontScale;
  // 글자 옆 아이콘은 화소 격자에 맞춘다. 배율을 곱한 크기(예: AX5 footnote 13 × 3.24 = 42.06)가 격자에서 벗어나면
  // 곁의 flex 글자가 그 폭(260.94)으로 재여 줄 수를 세고, 그릴 때는 격자로 넓혀진 폭(261)으로 그려 줄이 하나 적게 나온다.
  // 그러면 잰 높이와 그린 줄 사이에 한 줄만큼 빈 공간이 생긴다 (2026-12-11 AX5 결과 줄, design-v3 58.12 2차 1번)
  const size =
    props.textStyle === undefined
      ? props.size
      : PixelRatio.roundToNearestPixel(
          font[props.textStyle].fontSize *
            Math.min(scale, props.maxFontScale ?? scale),
        );
  if (symbolsAvailable) {
    return (
      <SymbolView
        name={name}
        size={size}
        tintColor={color}
        weight={props.weight}
        accessible={false}
        importantForAccessibility="no"
      />
    );
  }
  const glyph = INTERIM_GLYPH[name];
  if (glyph === "") return null;
  return (
    <Text
      lineBreakStrategyIOS="hangul-word"
      accessible={false}
      importantForAccessibility="no"
      allowFontScaling={false}
      style={{ color, fontSize: size }}
    >
      {glyph}
    </Text>
  );
}
