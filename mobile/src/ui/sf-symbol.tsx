import { SymbolView } from "expo-symbols";
import { Text } from "react-native";
import { nativeAvailability } from "./native-availability";

/** 이 앱이 쓰는 SF Symbols 이름 (docs/design-v2.md 1.8의 목록 안에서만). */
export type SfSymbolName =
  | "chevron.left"
  | "chevron.right"
  | "chevron.up"
  | "chevron.down"
  | "ellipsis"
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
  | "hand.thumbsup.fill"
  | "hand.thumbsdown.fill";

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
  // 평가 표시(12.3)는 곁의 글자("또 먹을래"·"별로")가 뜻을 맡아 임시 글자를 두지 않는다
  "hand.thumbsup.fill": "",
  "hand.thumbsdown.fill": "",
};

type SfSymbolProps = {
  name: SfSymbolName;
  size: number;
  color: string;
};

/** SF Symbols 아이콘 하나 (1.8). 뜻은 둘레의 글자나 버튼 이름이 맡으므로 VoiceOver는 읽지 않는다. */
export function SfSymbol({ name, size, color }: SfSymbolProps) {
  if (symbolsAvailable) {
    return (
      <SymbolView
        name={name}
        size={size}
        tintColor={color}
        accessible={false}
        importantForAccessibility="no"
      />
    );
  }
  const glyph = INTERIM_GLYPH[name];
  if (glyph === "") return null;
  return (
    <Text
      accessible={false}
      importantForAccessibility="no"
      style={{ color, fontSize: size, lineHeight: size }}
    >
      {glyph}
    </Text>
  );
}
