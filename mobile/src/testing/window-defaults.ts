import { Dimensions } from "react-native";

// React Native의 jest 대역은 창의 글자 배율(fontScale)을 2로 둔다. 앱은 배율 1.5 이상에서 나란한 것을 쌓으므로(design-v2 1.5),
// 창 크기를 따로 정하지 않은 테스트도 기기의 기본 글자 크기(배율 1)로 그린다. 큰 글자를 보는 테스트는 그 파일에서 따로 정한다.
// Dimensions.set은 받은 값으로 통째로 바꾸므로 window와 screen을 함께 준다.
Dimensions.set({
  window: { ...Dimensions.get("window"), fontScale: 1 },
  screen: { ...Dimensions.get("screen"), fontScale: 1 },
});
