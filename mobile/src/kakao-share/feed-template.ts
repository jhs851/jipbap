import type { KakaoFeedTemplate } from "@react-native-kakao/share";
import type { ShareCard } from "./now-meal-share";
import { SHARE_IMAGE_SIZE, SHARE_WEB_URL } from "./share-image";
import { SHARE_BUTTON_TITLE } from "./share-messages";

/**
 * 카카오 피드 템플릿에 넘기는 값 (design-v3 62.3). 표의 값만 넘긴다.
 * itemContent·social·buttons, 앱 실행 값(iosExecutionParams 등), 링크의 물음표 뒤 값은 넘기지 않는다 (500행 ②).
 */
export function feedTemplateOf(card: ShareCard): KakaoFeedTemplate {
  return {
    content: {
      title: card.title,
      description: card.description,
      imageUrl: card.imageUrl,
      imageWidth: SHARE_IMAGE_SIZE.width,
      imageHeight: SHARE_IMAGE_SIZE.height,
      link: { webUrl: SHARE_WEB_URL, mobileWebUrl: SHARE_WEB_URL },
    },
    buttonTitle: SHARE_BUTTON_TITLE,
  };
}
