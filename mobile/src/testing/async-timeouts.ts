/**
 * 화면 테스트의 기다리는 한도 (jest.config.js setupFilesAfterEnv, qa BUG2-03).
 *
 * 이 테스트들은 앱 전체(expo-router)를 그리고 가짜 서버 응답을 기다린다. 이 iMac(6코어)에서 다른 일(시뮬레이터, 서버 빌드)과
 * 함께 돌면 한 화면이 뜨는 데 1초를 넘기도 해서, RNTL 기본값(findBy·waitFor 1초)이면 화면이 맞는데도 실패했다.
 * 한도는 "실패를 알리기까지 기다리는 최대 시간"일 뿐이라, 통과하는 테스트의 시간과 검사 내용은 바뀌지 않는다.
 */
import { configure } from "@testing-library/react-native";

configure({ asyncUtilTimeout: 5000 });
