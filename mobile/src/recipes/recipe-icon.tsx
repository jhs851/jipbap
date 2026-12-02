import {
  Image,
  type ImageSourcePropType,
  useWindowDimensions,
  View,
} from "react-native";
import type { MainProtein } from "../../../domain/recipe.ts";
import { fontScale, size } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

/**
 * 레시피 그림 원본 (docs/icon/recipe/*.svg, design-v3 39.1)을 투명 바탕 PNG로 옮긴 것 (@1x 42 = 28 × 1.5, @2x, @3x).
 * 앱에 SVG를 그리는 네이티브 모듈이 없어 PNG 템플릿으로 그리고 색은 tintColor(inkMuted)로 칠한다.
 */
const SOURCES: Record<MainProtein | "snack", ImageSourcePropType> = {
  beef: require("../../assets/recipe-icons/beef.png"),
  pork: require("../../assets/recipe-icons/pork.png"),
  chicken: require("../../assets/recipe-icons/chicken.png"),
  seafood: require("../../assets/recipe-icons/seafood.png"),
  tofu: require("../../assets/recipe-icons/tofu.png"),
  snack: require("../../assets/recipe-icons/snack.png"),
};

export type RecipeIconSize = keyof typeof size.recipeIcon;

type RecipeIconProps = {
  /**
   * 레시피의 주 단백질 (B3-27): 점심·저녁은 값, 간식은 null(셰이커). 외식·스킵·치팅 칸이나 값이 빠졌거나 모르는 값이면 undefined:
   * 같은 폭의 빈 자리 (이름 정렬이 흔들리지 않게, 39.1·39.3)
   */
  protein: MainProtein | null | undefined | string;
  size: RecipeIconSize;
};

/** 그림 한 변의 길이: 표의 크기 × min(글자 배율, 1.5) (39.4) */
export function useRecipeIconSide(kind: RecipeIconSize): number {
  const scale = useWindowDimensions().fontScale;
  return size.recipeIcon[kind] * Math.min(scale, fontScale.recipeIconMax);
}

/** 레시피 그림 (design-v3 39장). 색은 늘 inkMuted, VoiceOver는 읽지 않는다 (장식) */
export function RecipeIcon({ protein, size: kind }: RecipeIconProps) {
  const colors = useColors();
  const side = useRecipeIconSide(kind);
  const key =
    protein === undefined
      ? "none"
      : protein === null
        ? "snack"
        : protein in SOURCES
          ? protein
          : "none";
  const source =
    protein === undefined
      ? undefined
      : protein === null
        ? SOURCES.snack
        : (SOURCES as Record<string, ImageSourcePropType | undefined>)[protein];
  if (source === undefined) {
    return (
      <View
        testID="recipe-icon-none"
        style={{ width: side, height: side }}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      />
    );
  }
  return (
    <Image
      testID={`recipe-icon-${key}`}
      source={source}
      style={{ width: side, height: side, tintColor: colors.inkMuted }}
      resizeMode="contain"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
