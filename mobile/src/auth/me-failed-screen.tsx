import { StyleSheet, View } from "react-native";
import { space } from "../theme/tokens";
import { LoadError } from "../ui/load-error";
import { TextButton } from "../ui/text-button";
import { useAuth } from "./auth-context";
import { AuthScroll } from "./auth-scroll";

/**
 * 세션은 있는데 내 상태(/api/me)를 읽지 못함 (design-v3 31.2): 탭 없는 화면에 v2 1.11 오류 화면(다시 시도)과
 * 그 아래 글자 버튼 로그아웃 (서버가 계속 안 될 때 다른 계정으로 바꿀 길). 로그아웃은 서버 요청이 실패해도 로그인 첫 화면으로.
 */
export function MeFailedScreen() {
  const { session, refreshMe, signOut } = useAuth();
  const retrying = session.kind === "me-failed" && session.retrying;
  return (
    <AuthScroll testID="me-failed-screen">
      <LoadError onRetry={() => void refreshMe()} retrying={retrying} />
      <View style={styles.signOut}>
        <TextButton
          label="로그아웃"
          disabled={retrying}
          onPress={() => void signOut()}
        />
      </View>
    </AuthScroll>
  );
}

const styles = StyleSheet.create({
  signOut: { alignItems: "center", marginTop: space.xs },
});
